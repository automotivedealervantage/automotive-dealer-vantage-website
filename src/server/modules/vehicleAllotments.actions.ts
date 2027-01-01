"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/action-state";
import { formatDate, todayIST } from "@/lib/dates";
import { canAccess } from "@/lib/permissions";
import type { HistoryEvent } from "@/lib/types";
import { PENDING_DELIVERY } from "@/lib/vehicleFinance";
import { assertModule } from "@/server/auth/dal";
import { audit } from "@/server/audit";
import { fail, getOwned, guarded, parseForm, RuleError } from "@/server/common";
import { getStore } from "@/server/store";
import { caseCanBeAllotted, caseEvent, deliverySections, returnSections } from "./vehicleAllotments";
import { activeSaleOf } from "./vehicleBilling";
import { nextMonthlyNo } from "./vehicleFinance";
import { removeUntouchedTracker } from "./vehicles";

export async function createAllotmentAction(vehicleId: string, caseId: string): Promise<ActionState> {
  let id = "";
  const result = await guarded(async () => {
    const user = await assertModule("financeTracker");
    const store = getStore();
    // both are read in the transaction, so a second user saving at the same time is refused
    await store.transaction(async (tx) => {
      const v = await getOwned(user, "vehicles", vehicleId, tx);
      const c = await getOwned(user, "financeCases", caseId, tx);
      if (c.dealerId !== v.dealerId) throw new RuleError("The vehicle and the finance case belong to different dealers.");
      if (v.status !== "STOCK" || v.allotmentId) throw new RuleError("This vehicle is not available any more.");
      if (!caseCanBeAllotted(c)) throw new RuleError(c.allotmentId ? `${c.caseNo} already has a vehicle allotted.` : `${c.caseNo} is ${c.status}.`);
      const sale = await activeSaleOf(vehicleId, tx);
      if (sale) throw new RuleError(`Vehicle Billing ${sale.invoiceNo} is already started for this vehicle. Cancel that billing first.`);
      const caseBranch = await tx.get("branches", c.branchId);
      const event: HistoryEvent = { at: new Date().toISOString(), by: user.username, event: "Vehicle allotted", details: "" };
      const allotmentNo = await nextMonthlyNo(tx, "allotmentSeries", "VA", v.dealerId);
      const a = await tx.create("vehicleAllotments", {
        dealerId: v.dealerId,
        branchId: v.branchId,
        allotmentNo,
        vehicleId,
        chassisNo: v.chassisNo,
        engineNo: v.engineNo,
        modelDescription: v.modelDescription,
        caseId,
        caseNo: c.caseNo,
        customerName: c.customerName,
        fatherName: c.fatherName,
        mobile: c.mobile,
        vehicleType: c.vehicleType,
        financeCompany: c.financeCompany,
        executiveName: c.executiveName,
        caseBranchName: caseBranch?.name ?? "",
        status: PENDING_DELIVERY,
        deliveryDate: "",
        saleId: "",
        invoiceNo: "",
        invoiceType: "",
        invoicedAt: "",
        history: [{ ...event, details: `${v.chassisNo} (${v.modelDescription}) to ${c.customerName}, ${c.caseNo}` }],
      });
      id = a.id;
      await tx.update("vehicles", vehicleId, { allotmentId: a.id, allotmentStatus: PENDING_DELIVERY });
      // the tracker never shows the chassis number, so the case keeps the allotment number and model
      await caseEvent(tx, caseId, { ...event, details: `${allotmentNo}, ${v.modelDescription}` }, { allotmentId: a.id });
      await audit(user, "create", "vehicle allotment", a.id, `${allotmentNo}: ${v.chassisNo} allotted to ${c.customerName} (${c.caseNo})`, { dealerId: v.dealerId, branchId: v.branchId }, tx);
    });
    return { ok: true };
  });
  if (result.ok && id) redirect(`/vehicle-allotments/${id}?saved=1`);
  return result;
}

export async function saveDeliveryAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const result = await guarded(async () => {
    const user = await assertModule("financeTracker");
    const parsed = parseForm(deliverySections, formData);
    if ("state" in parsed) return parsed.state;
    const { deliveryDate } = parsed.values;
    let early = "";
    await getStore().transaction(async (tx) => {
      const a = await getOwned(user, "vehicleAllotments", id, tx);
      const v = await tx.get("vehicles", a.vehicleId);
      // a vehicle billed before its delivery was entered stays Invoiced
      if (!v || a.deliveryDate || !["Invoiced", PENDING_DELIVERY].includes(a.status)) throw new RuleError("The delivery of this allotment can no longer be entered.");
      if (v.billingDate && deliveryDate < v.billingDate) {
        early = `Delivery date cannot be before the TVSM billing date ${formatDate(v.billingDate)}.`;
        return;
      }
      const status = a.status === "Invoiced" ? a.status : "Delivered";
      const event: HistoryEvent = { at: new Date().toISOString(), by: user.username, event: "Delivered", details: `Delivery date ${formatDate(deliveryDate)}` };
      await tx.update("vehicleAllotments", id, { status, deliveryDate, history: [...a.history, event] });
      await tx.update("vehicles", v.id, { allotmentStatus: status });
      await caseEvent(tx, a.caseId, { ...event, event: "Vehicle delivered", details: `${a.allotmentNo}, delivery date ${formatDate(deliveryDate)}` });
      await audit(user, "update", "vehicle allotment", id, `${a.allotmentNo}: ${a.chassisNo} delivered to ${a.customerName} on ${deliveryDate}`, { dealerId: a.dealerId, branchId: a.branchId }, tx);
    });
    return early ? fail({ deliveryDate: early }) : { ok: true };
  });
  if (result.ok) redirect(`/vehicle-allotments/${id}?saved=delivery`);
  return result;
}

/** Cancels the allotment; the same vehicle record is available stock again. An invoiced bill becomes Cancelled and is kept. */
export async function returnAllotmentAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const user = await assertModule("financeTracker");
    const store = getStore();
    const owned = await getOwned(user, "vehicleAllotments", id);
    const parsed = parseForm(returnSections(owned.status), formData);
    if ("state" in parsed) return parsed.state;
    const { reason, creditNoteNo = "" } = parsed.values;
    const invoiced = owned.status === "Invoiced";
    if (invoiced && !canAccess(user, "vehicleBilling")) throw new RuleError("Your login has no access to Vehicle Billing, which is needed to return an invoiced vehicle.");
    await store.transaction(async (tx) => {
      const a = await getOwned(user, "vehicleAllotments", id, tx);
      if (a.status === "Cancelled / Returned" || a.status !== owned.status) throw new RuleError("This allotment was changed meanwhile; open it again.");
      const at = new Date().toISOString();
      const by = user.username;
      const sale = await activeSaleOf(a.vehicleId, tx);
      if (!invoiced && sale) throw new RuleError(`Vehicle Billing ${sale.invoiceNo} is in progress for this vehicle. Cancel that billing first.`);
      if (invoiced && sale) {
        const why = `Vehicle returned (${a.allotmentNo}), credit note / cancellation ${creditNoteNo}: ${reason}`;
        await tx.update("vehicleSales", sale.id, { status: "Cancelled", cancelReason: why, history: [...sale.history, { at, by, changes: [`Invoiced bill cancelled. ${why}`] }] });
        for (const sv of await tx.list("serviceVehicles", { sourceVehicleId: a.vehicleId })) await removeUntouchedTracker(tx, sv.id, "the vehicle cannot go back to stock");
      }
      await tx.update("vehicles", a.vehicleId, {
        allotmentId: "",
        allotmentStatus: "",
        ...(invoiced
          ? { status: "STOCK", customerName: "", mobileNo: "", customerType: "", registrationDate: "", registrationNo: "", salesBranchName: "", serviceBranchId: "", insuranceCompany: "", insurancePolicyNo: "", insuranceExpiryDate: "" }
          : {}),
      });
      const physicalReturn = a.status !== PENDING_DELIVERY;
      const event: HistoryEvent = {
        at,
        by,
        event: physicalReturn ? "Vehicle returned to stock" : "Allotment cancelled",
        details: [`Reason: ${reason}`, physicalReturn && "physical return confirmed", creditNoteNo && `invoice ${a.invoiceNo} cancelled, credit note / cancellation no. ${creditNoteNo}`].filter(Boolean).join("; "),
      };
      await tx.update("vehicleAllotments", id, { status: "Cancelled / Returned", returned: { at, by, reason, physicalReturn, creditNoteNo }, history: [...a.history, event] });
      await caseEvent(tx, a.caseId, { ...event, details: `${a.allotmentNo}: ${event.details}` }, { allotmentId: "" });
      await audit(user, "status", "vehicle allotment", id, `${a.allotmentNo}: ${a.chassisNo} back to stock on ${todayIST()}. ${event.details}`, { dealerId: a.dealerId, branchId: a.branchId }, tx);
    });
    return { ok: true, message: "The vehicle is available in stock again." };
  });
}
