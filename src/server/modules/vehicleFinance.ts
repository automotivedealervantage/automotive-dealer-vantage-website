import "server-only";
import { todayIST } from "@/lib/dates";
import { money, round2 } from "@/lib/format";
import type { FormSection, Option } from "@/lib/forms";
import type { SessionUser } from "@/lib/permissions";
import type { Column, Row, Stat } from "@/lib/table";
import type { FinanceCase } from "@/lib/types";
import { CASE_AGE_BANDS, CASE_STATUSES, caseAge, caseAgeBand, caseDues, caseEntryDate, FI_STATUSES, FINANCE_VEHICLE_TYPES, isEnded } from "@/lib/vehicleFinance";
import { dateFilter, loadScoped, matches, type SP } from "@/server/common";
import { nameMaps } from "@/server/scope";
import type { DataStore } from "@/server/store";
import { billingMasters } from "./vehicleBilling";

/*
 * Vehicle Finance Tracker (client spec of 1 Jan 2027). A case is created with the customer's basic
 * details, its amounts are entered later inside the case, and a stock vehicle is linked by Vehicle
 * Allotment (vehicleAllotments.ts). No frame / chassis number is asked or shown in the tracker.
 */

export const caseSections: FormSection[] = [
  {
    title: "Customer",
    fields: [
      { name: "customerName", label: "Customer name", required: true, maxLength: 120 },
      { name: "fatherName", label: "Father's name", required: true, maxLength: 120 },
      { name: "mobile", label: "Mobile number", type: "mobile", required: true },
      { name: "vehicleType", label: "Vehicle type", type: "select", required: true, options: FINANCE_VEHICLE_TYPES },
      { name: "executiveId", label: "Sales executive", type: "select", dynamic: true, dependsOn: "branchId", required: true, hint: "Active employees of the branch." },
      { name: "remarks", label: "Initial remarks", type: "textarea", maxLength: 1000 },
    ],
  },
];

/** `first`: the credits received so far are asked once; later ones are entered as payments. */
export const financialSections = (first: boolean): FormSection[] => [
  {
    title: "Financial details",
    fields: [
      { name: "totalValue", label: "Vehicle total value (₹)", type: "money", required: true, min: 1 },
      { name: "dpShare", label: "DP share (₹)", type: "money", required: true },
      { name: "financeShare", label: "Finance share (₹)", type: "money", required: true, hint: "DP share + Finance share must equal the vehicle total value." },
      { name: "financeCompany", label: "Finance company", type: "select", dynamic: true, hint: "From the Financier list of Vehicle Billing. Required when there is a finance share." },
      ...(first
        ? ([
            { name: "dpCredit", label: "DP credit, opening (₹)", type: "money", hint: "DP already received. Later receipts go in Payments." },
            { name: "financeCredit", label: "Finance credit, opening (₹)", type: "money", hint: "Already received from the finance company." },
          ] as const)
        : []),
      { name: "fiStatus", label: "FI status", type: "select", required: true, options: FI_STATUSES },
      { name: "financialRemarks", label: "Financial remarks", type: "textarea", maxLength: 1000 },
    ],
  },
];

const REVERSAL = "Reversal / Refund";

export const casePaymentSections = (ended: boolean): FormSection[] => [
  {
    fields: [
      { name: "kind", label: "DP or Finance", type: "select", required: true, options: ["DP", "Finance"] },
      { name: "type", label: "Entry", type: "select", required: true, options: ended ? [REVERSAL] : ["Receipt", REVERSAL], hint: "A wrong entry is not changed; reverse it with a reason." },
      { name: "amount", label: "Amount (₹)", type: "money", required: true, min: 0.01 },
      { name: "mode", label: "Payment mode", type: "select", options: ["Cash", "UPI", "Bank transfer", "Cheque", "Card"] },
      { name: "reference", label: "Payment reference", maxLength: 60, uppercase: true },
      { name: "paymentRemarks", label: "Remarks / reason", type: "textarea", maxLength: 500, requiredIf: { field: "type", in: [REVERSAL] }, hint: "A reason is required for a reversal or refund." },
    ],
  },
];

export const noteSections: FormSection[] = [{ fields: [{ name: "note", label: "New note", type: "textarea", required: true, maxLength: 2000, hint: "Saved with your login and the time. It cannot be changed later." }] }];

export const endCaseSections: FormSection[] = [
  {
    fields: [
      { name: "endAs", label: "Action", type: "select", required: true, options: [{ value: "Cancelled", label: "Cancel case" }, { value: "Rejected", label: "Reject case" }] },
      { name: "reason", label: "Reason", required: true, maxLength: 300, wide: true },
      { name: "endRemarks", label: "Remarks", type: "textarea", maxLength: 1000 },
      { name: "confirm", label: "Confirmation", type: "checkbox", required: true, placeholder: "I confirm. This cannot be undone.", wide: true },
    ],
  },
];

/** Active employees as options, grouped by branch; the sales staff first. */
export async function salesExecutiveOptions(user: SessionUser): Promise<Option[]> {
  const { rows } = await loadScoped(user, "employees");
  const sales = (d: string) => (d.startsWith("Sales") ? 0 : 1);
  return rows
    .filter((e) => e.active)
    .sort((a, b) => sales(a.designation) - sales(b.designation) || a.name.localeCompare(b.name))
    .map((e) => ({ value: e.id, label: `${e.name} (${e.designation})`, group: e.branchId }));
}

/** Names offered as finance company: the active financiers used when making a bill. */
export const financeCompanies = async (dealerId: string): Promise<string[]> => (await billingMasters(dealerId, "Financier")).filter((m) => m.active).map((m) => m.name);

/** Next number of a dealer's monthly series; call inside a transaction, so two users never get the same one. */
export async function nextMonthlyNo(tx: DataStore, series: "financeCaseSeries" | "allotmentSeries", prefix: string, dealerId: string): Promise<string> {
  const [y, m] = todayIST().split("-");
  const month = `${m}${y.slice(2)}`;
  const id = `${series}_${dealerId}_${month}`;
  const saved = await tx.get("settings", id);
  const lastSerial = (saved?.lastSerial ?? 0) + 1;
  if (saved) await tx.update("settings", id, { lastSerial });
  else await tx.create("settings", { id, lastSerial });
  return `${prefix}-${month}-${String(lastSerial).padStart(4, "0")}`;
}

// ---------- list and dashboard cards ----------

export const financeCaseColumns: Column[] = [
  { key: "caseNo", label: "Case ID", type: "mono", link: true },
  { key: "entryDate", label: "Entry date", type: "date" },
  { key: "customerName", label: "Customer" },
  { key: "fatherName", label: "Father's name", exportOnly: true },
  { key: "mobile", label: "Mobile" },
  { key: "vehicleType", label: "Vehicle type" },
  { key: "financeCompany", label: "Finance company" },
  { key: "executive", label: "Sales executive" },
  { key: "status", label: "Status", type: "badge" },
  { key: "fiStatus", label: "FI" },
  { key: "ageDays", label: "Case age", type: "days" },
  { key: "totalValue", label: "Vehicle value", type: "money", exportOnly: true },
  { key: "dpShare", label: "DP share", type: "money", exportOnly: true },
  { key: "dpCredit", label: "DP credit", type: "money", exportOnly: true },
  { key: "financeShare", label: "Finance share", type: "money", exportOnly: true },
  { key: "financeCredit", label: "Finance credit", type: "money", exportOnly: true },
  { key: "dpDue", label: "DP due", type: "money", total: true },
  { key: "financeDue", label: "Finance due", type: "money", total: true },
  { key: "totalDue", label: "Total due", type: "money", total: true },
  { key: "allotted", label: "Vehicle allotted" },
  { key: "branch", label: "Branch" },
  { key: "dealer", label: "Dealer", exportOnly: true },
  { key: "endedOn", label: "Closed / cancelled / rejected on", type: "date", exportOnly: true },
  { key: "endReason", label: "Reason", exportOnly: true },
  { key: "remarks", label: "Initial remarks", exportOnly: true },
];

export const PATH = "/vehicle-finance";

export async function listFinanceCases(user: SessionUser, sp: SP): Promise<{ rows: Row[]; stats: Stat[]; companies: string[]; executives: Option[] }> {
  const [{ rows: all, scope }, names] = await Promise.all([loadScoped(user, "financeCases", sp), nameMaps()]);
  const today = todayIST();
  const list = all
    .map((c) => ({ c, age: caseAge(c, today), due: caseDues(c) }))
    .filter(({ c }) => !sp.company || c.financeCompany === sp.company)
    .filter(({ c }) => !sp.executive || c.executiveId === sp.executive)
    .filter(({ c }) => !sp.type || c.vehicleType === sp.type)
    .filter(({ c }) => !sp.fi || c.fiStatus === sp.fi)
    .filter(({ c }) => !sp.status || c.status === sp.status)
    .filter(({ age }) => !sp.age || caseAgeBand(age) === sp.age)
    // nothing more is collected on a cancelled or rejected case; its balance stays in the case
    .filter(({ c, due }) => !sp.due || (!isEnded(c) && due.totalDue > 0))
    .filter(({ c }) => dateFilter(sp, caseEntryDate(c)))
    .filter(({ c }) => matches(sp.q, c.caseNo, c.customerName, c.fatherName, c.mobile))
    .sort((a, b) => b.c.createdAt.localeCompare(a.c.createdAt));

  const rows: Row[] = list.map(({ c, age, due }) => ({
    id: c.id,
    href: `${PATH}/${c.id}`,
    caseNo: c.caseNo,
    entryDate: caseEntryDate(c),
    customerName: c.customerName,
    fatherName: c.fatherName,
    mobile: c.mobile,
    vehicleType: c.vehicleType,
    financeCompany: c.financeCompany,
    executive: c.executiveName,
    status: c.status,
    fiStatus: c.fiStatus,
    ageDays: age,
    totalValue: c.totalValue,
    dpShare: c.dpShare,
    dpCredit: c.dpCredit,
    financeShare: c.financeShare,
    financeCredit: c.financeCredit,
    ...(isEnded(c) ? { dpDue: null, financeDue: null, totalDue: null } : due),
    allotted: c.allotmentId ? "Yes" : "No",
    branch: names.branch.get(c.branchId) ?? "—",
    dealer: names.dealer.get(c.dealerId) ?? "—",
    endedOn: c.endedOn,
    endReason: c.endReason,
    remarks: c.remarks,
  }));

  // a card keeps the other filters and replaces what another card chose
  const link = (own: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v && !["status", "age", "due", "saved"].includes(k) ? [[k, v]] : [])));
    for (const [k, v] of Object.entries(own)) p.set(k, v);
    return `${PATH}${p.size ? `?${p}` : ""}`;
  };
  const sum = (items: typeof list, k: "dpDue" | "financeDue" | "totalDue") => money(round2(items.reduce((s, x) => s + x.due[k], 0))).replace(/\s/g, "\u00a0");
  const by = (status: FinanceCase["status"]) => list.filter((x) => x.c.status === status);
  const pending = list.filter((x) => !isEnded(x.c) && x.due.totalDue > 0);
  const card = (status: FinanceCase["status"], tone: Stat["tone"], sub?: string): Stat => ({ label: status, value: String(by(status).length), tone, sub, href: link({ status }) });
  const stats: Stat[] = [
    { label: "Total cases", value: String(list.length), tone: "blue", href: link({}) },
    { label: "Payment pending", value: String(pending.length), tone: "red", sub: `Total ${sum(pending, "totalDue")} · DP ${sum(pending, "dpDue")} · Finance ${sum(pending, "financeDue")}`, href: link({ due: "Pending" }) },
    card("Open", "orange"),
    card("DP Pending", "orange", `DP due ${sum(by("DP Pending"), "dpDue")}`),
    card("Finance Credit Pending", "purple", `Finance due ${sum(by("Finance Credit Pending"), "financeDue")}`),
    card("Closed", "green"),
    card("Cancelled", "gray"),
    card("Rejected", "gray"),
    ...CASE_AGE_BANDS.map((b): Stat => ({ label: `Case age ${b}`, value: String(list.filter((x) => caseAgeBand(x.age) === b).length), tone: "teal", href: link({ age: b }) })),
  ];

  const masters = scope.dealerId ? await financeCompanies(scope.dealerId) : [];
  return {
    rows,
    stats,
    companies: [...new Set([...masters, ...all.map((c) => c.financeCompany)])].filter(Boolean).sort(),
    executives: [...new Map(all.map((c) => [c.executiveId, c.executiveName]))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
  };
}

export { CASE_AGE_BANDS, CASE_STATUSES, FI_STATUSES, FINANCE_VEHICLE_TYPES };
