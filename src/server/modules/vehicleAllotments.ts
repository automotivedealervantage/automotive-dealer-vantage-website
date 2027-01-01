import "server-only";
import type { FormSection } from "@/lib/forms";
import type { SessionUser } from "@/lib/permissions";
import type { Column, Row, Stat } from "@/lib/table";
import type { AllotmentStatus, FinanceCase, Vehicle, VehicleAllotment, VehicleSale } from "@/lib/types";
import { isEnded, PENDING_DELIVERY } from "@/lib/vehicleFinance";
import { dateFilter, loadScoped, matches, RuleError, type SP } from "@/server/common";
import { nameMaps } from "@/server/scope";
import type { DataStore } from "@/server/store";

/*
 * Vehicle Allotment: a stock vehicle is given to a finance case, delivered, and billed in the
 * existing Vehicle Billing. The vehicle record stays the same: its `status` is STOCK until the Tax
 * Invoice (billing needs that), and `allotmentId` / `allotmentStatus` on it lock it for the case.
 */

export const caseCanBeAllotted = (c: FinanceCase) => !isEnded(c) && !c.allotmentId;

/** A vehicle allotted to a customer leaves the stock only through Vehicle Billing, or after the allotment is cancelled. */
export function assertNotAllotted(v: Vehicle) {
  if (v.status === "STOCK" && v.allotmentId) throw new RuleError("This vehicle is allotted to a customer. Sell it through Vehicle Billing, or cancel its allotment first.");
}

/** Called in the transaction that saves the Tax Invoice (and when the invoice number is corrected later). */
export async function invoiceAllotment(tx: DataStore, by: string, v: Vehicle, sale: Pick<VehicleSale, "id" | "invoiceNo">): Promise<Pick<Vehicle, "allotmentStatus">> {
  const a = v.allotmentId ? await tx.get("vehicleAllotments", v.allotmentId) : null;
  if (!a) return {};
  const at = new Date().toISOString();
  const again = a.status === "Invoiced";
  if (again && a.invoiceNo === sale.invoiceNo) return {};
  const event = again ? { at, by, event: "Invoice number changed", details: `${a.invoiceNo} → ${sale.invoiceNo}` } : { at, by, event: "Invoiced", details: `Tax Invoice ${sale.invoiceNo}` };
  await tx.update("vehicleAllotments", a.id, { status: "Invoiced", saleId: sale.id, invoiceNo: sale.invoiceNo, invoiceType: "Tax Invoice", invoicedAt: a.invoicedAt || at, history: [...a.history, event] });
  await caseEvent(tx, a.caseId, { ...event, event: `Vehicle ${event.event.toLowerCase()}`, details: `${a.allotmentNo}: ${event.details}` });
  return { allotmentStatus: "Invoiced" };
}

/** Writes an allotment event in the history of its finance case. */
export async function caseEvent(tx: DataStore, caseId: string, event: FinanceCase["history"][number], patch: Partial<FinanceCase> = {}) {
  const c = await tx.get("financeCases", caseId);
  if (c) await tx.update("financeCases", caseId, { ...patch, history: [...c.history, event] });
}

export const deliverySections: FormSection[] = [{ fields: [{ name: "deliveryDate", label: "Delivery date", type: "date", required: true, notFuture: true, hint: "Day the customer received the vehicle. It is not the invoice date." }] }];

export const returnSections = (status: AllotmentStatus): FormSection[] => [
  {
    fields: [
      { name: "reason", label: "Reason", required: true, maxLength: 300, wide: true },
      ...(status === "Invoiced" ? [{ name: "creditNoteNo", label: "Credit note / invoice cancellation no.", required: true, uppercase: true, maxLength: 60, hint: "The bill is then marked Cancelled in Vehicle Billing; its number is not used again." }] : []),
      status === PENDING_DELIVERY
        ? { name: "confirm", label: "Confirmation", type: "checkbox" as const, required: true, placeholder: "Cancel this allotment", wide: true }
        : { name: "confirm", label: "Physical return", type: "checkbox" as const, required: true, placeholder: "The vehicle is physically back with us", wide: true },
    ],
  },
];

// ---------- lists ----------

export const ALLOTMENT_TABS = [
  { key: "pending", label: "Allotted / Pending Delivery", statuses: [PENDING_DELIVERY] },
  { key: "allotted", label: "Allotment (delivered)", statuses: ["Delivered", "Invoiced"] },
  { key: "returned", label: "Cancelled / Returned", statuses: ["Cancelled / Returned"] },
] as const;

export const allotmentTab = (sp: SP) => ALLOTMENT_TABS.find((t) => t.key === sp.tab) ?? ALLOTMENT_TABS[0];

export function allotmentColumns(sp: SP): Column[] {
  const tab = allotmentTab(sp).key;
  return [
    { key: "allotmentNo", label: "Allotment ID", type: "mono", link: true },
    { key: "allottedAt", label: "Allotted on", type: "timestamp" },
    { key: "chassisNo", label: "Chassis no.", type: "mono" },
    { key: "modelDescription", label: "Model" },
    { key: "customerName", label: "Customer" },
    { key: "fatherName", label: "Father's name" },
    { key: "mobile", label: "Mobile" },
    { key: "caseNo", label: "Finance case", type: "mono", hrefKey: "caseHref" },
    { key: "financeCompany", label: "Finance company", exportOnly: true },
    { key: "executiveName", label: "Sales executive" },
    ...(tab !== "pending" ? [{ key: "deliveryDate", label: "Delivery date", type: "date" } as const] : []),
    ...(tab === "allotted" ? [{ key: "status", label: "Status", type: "badge" } as const, { key: "invoiceNo", label: "Invoice no." }] : []),
    ...(tab === "returned"
      ? [
          { key: "returnedAt", label: "Cancelled / returned on", type: "timestamp" } as const,
          { key: "reason", label: "Reason", wrap: true },
          { key: "physicalReturn", label: "Physical return" },
          { key: "creditNoteNo", label: "Credit note no." },
          { key: "returnedBy", label: "By" },
        ]
      : []),
    { key: "branch", label: "Branch" },
    { key: "dealer", label: "Dealer", exportOnly: true },
  ];
}

export async function listAllotments(user: SessionUser, sp: SP): Promise<{ rows: Row[]; stats: Stat[] }> {
  const [{ rows: all }, names] = await Promise.all([loadScoped(user, "vehicleAllotments", sp), nameMaps()]);
  const statuses: readonly string[] = allotmentTab(sp).statuses;
  const rows = all
    .filter((a) => statuses.includes(a.status) && (!sp.status || a.status === sp.status))
    .filter((a) => dateFilter(sp, a.deliveryDate))
    .filter((a) => matches(sp.q, a.allotmentNo, a.caseNo, a.chassisNo, a.engineNo, a.modelDescription, a.customerName, a.fatherName, a.mobile, a.invoiceNo))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((a) => ({
      id: a.id,
      href: `/vehicle-allotments/${a.id}`,
      allotmentNo: a.allotmentNo,
      allottedAt: a.createdAt,
      chassisNo: a.chassisNo,
      modelDescription: a.modelDescription,
      customerName: a.customerName,
      fatherName: a.fatherName,
      mobile: a.mobile,
      caseNo: a.caseNo,
      caseHref: `/vehicle-finance/${a.caseId}`,
      financeCompany: a.financeCompany,
      executiveName: a.executiveName,
      deliveryDate: a.deliveryDate,
      status: a.status,
      invoiceNo: a.invoiceNo,
      returnedAt: a.returned?.at ?? "",
      reason: a.returned?.reason ?? "",
      physicalReturn: a.returned ? (a.returned.physicalReturn ? "Yes" : "Not delivered") : "",
      creditNoteNo: a.returned?.creditNoteNo ?? "",
      returnedBy: a.returned?.by ?? "",
      branch: names.branch.get(a.branchId) ?? "—",
      dealer: names.dealer.get(a.dealerId) ?? "—",
    }));
  const n = (s: VehicleAllotment["status"]) => String(all.filter((a) => a.status === s).length);
  const stats: Stat[] = [
    { label: "Allotted vehicles", value: n(PENDING_DELIVERY), tone: "orange", sub: "awaiting delivery", href: "/vehicle-allotments?tab=pending" },
    { label: "Delivered, not billed", value: n("Delivered"), tone: "teal", href: "/vehicle-allotments?tab=allotted&status=Delivered" },
    { label: "Invoiced", value: n("Invoiced"), tone: "green", href: "/vehicle-allotments?tab=allotted&status=Invoiced" },
    { label: "Cancelled / Returned", value: n("Cancelled / Returned"), tone: "gray", href: "/vehicle-allotments?tab=returned" },
  ];
  return { rows, stats };
}
