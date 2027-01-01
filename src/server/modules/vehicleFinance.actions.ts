"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { todayIST } from "@/lib/dates";
import { money, round2 } from "@/lib/format";
import type { FinanceCase, FinancePayment, HistoryEvent } from "@/lib/types";
import { caseDues, caseStatus, isEnded } from "@/lib/vehicleFinance";
import { assertModule } from "@/server/auth/dal";
import { audit } from "@/server/audit";
import { fail, getOwned, guarded, parseForm, RuleError, writeScope } from "@/server/common";
import { getStore, type DataStore } from "@/server/store";
import { casePaymentSections, caseSections, endCaseSections, financeCompanies, financialSections, nextMonthlyNo, noteSections } from "./vehicleFinance";

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export async function createFinanceCaseAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let id = "";
  const result = await guarded(async () => {
    const user = await assertModule("financeTracker");
    const parsed = parseForm(caseSections, formData);
    if ("state" in parsed) return parsed.state;
    const v = parsed.values;
    const { dealer, branch } = await writeScope(user, formData);
    const store = getStore();
    const executive = await store.get("employees", v.executiveId);
    if (!executive?.active || executive.branchId !== branch.id) return fail({ executiveId: "Choose an active employee of this branch." });
    await store.transaction(async (tx) => {
      const caseNo = await nextMonthlyNo(tx, "financeCaseSeries", "VFT", dealer.id);
      const customerName = clean(v.customerName);
      const at = new Date().toISOString();
      const made = await tx.create("financeCases", {
        dealerId: dealer.id,
        branchId: branch.id,
        caseNo,
        customerName,
        fatherName: clean(v.fatherName),
        mobile: v.mobile,
        vehicleType: v.vehicleType,
        executiveId: executive.id,
        executiveName: executive.name,
        remarks: v.remarks,
        financeCompany: "",
        totalValue: 0,
        dpShare: 0,
        financeShare: 0,
        dpCredit: 0,
        financeCredit: 0,
        fiStatus: "FI Not Done",
        financialRemarks: "",
        status: "Open",
        endedOn: "",
        endReason: "",
        allotmentId: "",
        payments: [],
        notes: [],
        history: [{ at, by: user.username, event: "Case created", details: [`${customerName}, father ${clean(v.fatherName)}, ${v.mobile}, ${v.vehicleType}, ${executive.name}, ${branch.name}`, v.remarks].filter(Boolean).join(". Remarks: ") }],
      });
      id = made.id;
      await audit(user, "create", "finance case", id, `${caseNo} created: ${customerName}, ${v.vehicleType}`, { dealerId: dealer.id, branchId: branch.id }, tx);
    });
    return { ok: true };
  });
  if (result.ok && id) redirect(`/vehicle-finance/${id}?saved=1`);
  return result;
}

type Change = { patch: Partial<FinanceCase>; events: Omit<HistoryEvent, "at" | "by">[] };

/** Saves a change of a case together with its history, and the status that follows from it. */
async function changeCase(id: string, work: (c: FinanceCase, by: string, at: string, tx: DataStore) => Change | Promise<Change>): Promise<void> {
  const user = await assertModule("financeTracker");
  await getStore().transaction(async (tx) => {
    const c = await getOwned(user, "financeCases", id, tx);
    const at = new Date().toISOString();
    const { patch, events } = await work(c, user.username, at, tx);
    const next = { ...c, ...patch };
    const status = caseStatus(next);
    if (status !== c.status) {
      events.push({ event: "Status", details: `${c.status} → ${status}` });
      // the age stops on the closing day, and runs again when a reversal opens the case
      if (!isEnded(next)) patch.endedOn = status === "Closed" ? todayIST() : "";
    }
    if (!events.length) throw new RuleError("Nothing was changed.");
    await tx.update("financeCases", id, { ...patch, status, history: [...c.history, ...events.map((e) => ({ at, by: user.username, ...e }))] });
    await audit(user, isEnded(next) && !isEnded(c) ? "status" : "update", "finance case", id, `${c.caseNo}: ${events.map((e) => `${e.event}: ${e.details}`).join("; ")}`, { dealerId: c.dealerId, branchId: c.branchId }, tx);
  });
}

function assertRunning(c: FinanceCase) {
  if (isEnded(c)) throw new RuleError(`This case is ${c.status}; it can no longer be changed.`);
}

export async function saveFinancialsAction(id: string, first: boolean, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const user = await assertModule("financeTracker");
    const owned = await getOwned(user, "financeCases", id);
    const parsed = parseForm(financialSections(first), formData);
    if ("state" in parsed) return parsed.state;
    const v = parsed.values;
    const [totalValue, dpShare, financeShare] = [Number(v.totalValue), Number(v.dpShare), Number(v.financeShare)];
    const errors: Record<string, string> = {};
    if (round2(dpShare + financeShare) !== totalValue) errors.financeShare = `DP share + Finance share is ${money(round2(dpShare + financeShare))}; it must equal the vehicle total value ${money(totalValue)}.`;
    if (financeShare > 0 && !v.financeCompany) errors.financeCompany = "Choose the finance company.";
    if (v.financeCompany && v.financeCompany !== owned.financeCompany && !(await financeCompanies(owned.dealerId)).includes(v.financeCompany)) errors.financeCompany = "Choose a finance company from the Financier list of Vehicle Billing.";
    const credits = { dpCredit: first ? Number(v.dpCredit || 0) : owned.dpCredit, financeCredit: first ? Number(v.financeCredit || 0) : owned.financeCredit };
    if (credits.dpCredit > dpShare) errors[first ? "dpCredit" : "dpShare"] = `DP credit ${money(credits.dpCredit)} cannot be more than the DP share.`;
    if (credits.financeCredit > financeShare) errors[first ? "financeCredit" : "financeShare"] ??= `Finance credit ${money(credits.financeCredit)} cannot be more than the finance share.`;
    if (Object.keys(errors).length) return fail(errors);

    await changeCase(id, (c, by, at) => {
      assertRunning(c);
      if (first !== !c.totalValue || (!first && (c.dpCredit !== owned.dpCredit || c.financeCredit !== owned.financeCredit))) throw new RuleError("This case was changed meanwhile; open it again.");
      const amounts = { totalValue, dpShare, financeShare };
      const labels = { totalValue: "Vehicle total value", dpShare: "DP share", financeShare: "Finance share" };
      const text = { financeCompany: v.financeCompany, financialRemarks: v.financialRemarks };
      const changed = [
        ...(Object.keys(amounts) as (keyof typeof amounts)[]).filter((k) => c[k] !== amounts[k]).map((k) => `${labels[k]}: ${first ? "—" : money(c[k])} → ${money(amounts[k])}`),
        ...(c.financeCompany !== text.financeCompany ? [`Finance company: ${c.financeCompany || "—"} → ${text.financeCompany || "—"}`] : []),
        ...(c.financialRemarks !== text.financialRemarks ? [`Remarks: ${c.financialRemarks || "—"} → ${text.financialRemarks || "—"}`] : []),
      ];
      const events: Change["events"] = changed.length ? [{ event: first ? "Financial details entered" : "Financial details changed", details: changed.join("; ") }] : [];
      const openings: FinancePayment[] = [];
      if (first) {
        for (const [kind, amount] of [["DP", credits.dpCredit], ["Finance", credits.financeCredit]] as const) {
          if (!amount) continue;
          openings.push({ at, by, kind, type: "Opening credit", amount, mode: "", reference: "", remarks: "" });
          events.push({ event: `${kind} opening credit`, details: money(amount) });
        }
      }
      const fiStatus = v.fiStatus as FinanceCase["fiStatus"];
      if (fiStatus !== c.fiStatus) events.push({ event: "FI status", details: `${c.fiStatus} → ${fiStatus}` });
      return { patch: { ...amounts, ...text, ...credits, fiStatus, payments: [...c.payments, ...openings] }, events };
    });
    return { ok: true, message: "Financial details saved." };
  });
}

export async function addCasePaymentAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    // a cancelled or rejected case takes only a refund
    const parsed = parseForm(casePaymentSections(false), formData);
    if ("state" in parsed) return parsed.state;
    const v = parsed.values;
    const amount = Number(v.amount);
    const kind = v.kind as FinancePayment["kind"];
    const receipt = v.type === "Receipt";
    await changeCase(id, (c, by, at) => {
      if (receipt) assertRunning(c);
      if (!c.totalValue) throw new RuleError("Save the financial details first.");
      const key = kind === "DP" ? "dpCredit" : "financeCredit";
      const due = caseDues(c)[kind === "DP" ? "dpDue" : "financeDue"];
      if (receipt && amount > due) throw new RuleError(`Only ${money(due)} of the ${kind} share is due; a credit cannot be more than the share.`);
      if (!receipt && amount > c[key]) throw new RuleError(`Only ${money(c[key])} of ${kind} is received; more cannot be reversed.`);
      const entry: FinancePayment = { at, by, kind, type: v.type as FinancePayment["type"], amount, mode: v.mode, reference: v.reference, remarks: v.paymentRemarks };
      return {
        patch: { [key]: round2(c[key] + (receipt ? amount : -amount)), payments: [...c.payments, entry] },
        events: [{ event: `${kind} ${receipt ? "receipt" : "reversal / refund"}`, details: [money(amount), v.mode, v.reference && `ref. ${v.reference}`, v.paymentRemarks && `${receipt ? "remarks" : "reason"}: ${v.paymentRemarks}`].filter(Boolean).join(", ") }],
      };
    });
    return { ok: true, message: `${money(amount)} saved.` };
  });
}

export async function addCaseNoteAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const parsed = parseForm(noteSections, formData);
    if ("state" in parsed) return parsed.state;
    const text = parsed.values.note;
    await changeCase(id, (c, by, at) => ({ patch: { notes: [...c.notes, { at, by, text }] }, events: [{ event: "Note", details: text }] }));
    return { ok: true, message: "Note added." };
  });
}

/** Cancel and Reject are final; nothing of the case is removed. */
export async function endCaseAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const parsed = parseForm(endCaseSections, formData);
    if ("state" in parsed) return parsed.state;
    const v = parsed.values;
    const status = v.endAs as "Cancelled" | "Rejected";
    await changeCase(id, (c) => {
      assertRunning(c);
      if (c.allotmentId) throw new RuleError("A vehicle is allotted to this case. Cancel the allotment or return the vehicle first.");
      return {
        patch: { status, endedOn: todayIST(), endReason: v.reason },
        events: [{ event: `Case ${status.toLowerCase()}`, details: [`Reason: ${v.reason}`, v.endRemarks && `Remarks: ${v.endRemarks}`].filter(Boolean).join(". ") }],
      };
    });
    return { ok: true, message: `Case ${status.toLowerCase()}.` };
  });
}
