import "server-only";
import { formatDate, nowISTLocal } from "@/lib/dates";
import { PENDING_DELIVERY } from "@/lib/vehicleFinance";
import { canAccess, type SessionUser } from "@/lib/permissions";
import type { Column, Row } from "@/lib/table";
import type { Vehicle } from "@/lib/types";
import { getStore } from "@/server/store";

export const vehicleHistoryColumns: Column[] = [
  { key: "date", label: "Date", type: "date" },
  { key: "status", label: "Status", type: "badge" },
  { key: "location", label: "Stock location" },
  { key: "event", label: "What happened" },
  { key: "details", label: "Details", wrap: true },
  { key: "enteredOn", label: "Entered in DMS", type: "timestamp" },
  { key: "by", label: "By" },
];

interface Entry {
  date: string;
  event: string;
  details: string;
  enteredOn?: string;
  by?: string;
  /** set only when this entry changes it; other rows show the value of the row before */
  status?: string;
  location?: string;
}

const day = (iso: string) => nowISTLocal(new Date(iso)).slice(0, 10);

/**
 * Every status and stock location of a vehicle by date from its PDI entry, newest first. Built from the vehicle, its
 * billings and the activity log, so it also covers vehicles entered before this screen existed.
 * `by` is blank for entries the log does not have (bulk uploads).
 */
export async function vehicleHistory(user: SessionUser, v: Vehicle): Promise<Row[]> {
  const store = getStore();
  const [logList, saleList, allotments] = await Promise.all([
    store.list("auditLogs", { dealerId: v.dealerId, branchId: v.branchId, entityId: v.id }),
    store.list("vehicleSales", { vehicleId: v.id }),
    store.list("vehicleAllotments", { vehicleId: v.id }),
  ]);
  const logs = logList.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const sales = saleList.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const invoiced = sales.find((s) => s.status === "Invoiced");
  const soldOn = v.status === "SOLD" ? invoiced?.invoiceDate || v.registrationDate || day(v.updatedAt) : "";

  const moves = logs.flatMap((l) => {
    const m = l.entity === "vehicle" && l.action === "update" ? /stockLocation: (.*?) → (.*?)(?:; |$)/.exec(l.summary) : null;
    return m ? [{ log: l, from: m[1], to: m[2] }] : [];
  });
  const made = logs.find((l) => l.entity === "vehicle" && l.action === "create");
  // same-day entries keep the order they are added in
  const list: Entry[] = [
    {
      date: day(v.createdAt),
      status: "STOCK",
      location: moves[0]?.from ?? v.stockLocation,
      event: "PDI Entry",
      details: `${v.purchaseType === "DEALER" ? `Purchased from ${v.purchaseDealerName || "dealer"}` : "Purchased from TVSM"}, invoice ${v.tvsmInvoiceNo || "—"}, TVSM billing date ${formatDate(v.billingDate)}`,
      enteredOn: v.createdAt,
      by: made?.actor,
    },
    ...moves.map((m) => ({ date: day(m.log.createdAt), location: m.to, event: "Stock location changed", details: `${m.from} → ${m.to}`, enteredOn: m.log.createdAt, by: m.log.actor })),
  ];

  // an invoiced bill that was cancelled came back through its allotment, whose rows tell it below
  if (canAccess(user, "vehicleBilling")) {
    for (const s of sales.filter((x) => x.status !== "Invoiced" && !x.invoice)) {
      list.push({ date: s.invoiceDate, event: "Vehicle billing started", details: `Bill ${s.invoiceNo}`, enteredOn: s.createdAt, by: s.history[0]?.by });
      const end = s.status === "Cancelled" ? s.history.at(-1) : undefined;
      if (end) list.push({ date: day(end.at), event: "Vehicle billing cancelled", details: `Bill ${s.invoiceNo}`, enteredOn: end.at, by: end.by });
    }
  }

  const transfers = logs.filter((l) => l.entity === "other dealer sale");
  for (const l of transfers) {
    const removed = l.action === "delete";
    const date = (!removed && / on (\d{4}-\d{2}-\d{2})$/.exec(l.summary)?.[1]) || day(l.createdAt);
    list.push({
      date,
      // a sale to the customer can be dated before the day a wrong entry was removed
      status: !removed ? "OTHER DEALER SOLD" : soldOn && date > soldOn ? "SOLD" : "STOCK",
      event: removed ? "Other dealer sale removed" : "Sold to other dealer",
      details: removed ? "Vehicle back in stock" : (/ sold to (.*) on \d{4}-\d{2}-\d{2}$/.exec(l.summary)?.[1] ?? l.summary),
      enteredOn: l.createdAt,
      by: l.actor,
    });
  }
  if (v.status === "OTHER DEALER SOLD" && transfers.at(-1)?.action !== "update")
    list.push({ date: v.dealerSaleDate || day(v.updatedAt), status: "OTHER DEALER SOLD", event: "Sold to other dealer", details: `${v.receivingDealerName} (${v.receivingDealerLocation})` });

  for (const a of allotments.sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    for (const h of a.history) {
      const status = { "Vehicle allotted": PENDING_DELIVERY, Delivered: "DELIVERED", Invoiced: "SOLD", "Allotment cancelled": "STOCK", "Vehicle returned to stock": "STOCK" }[h.event];
      // the sale itself is the row "Sold to customer" below, unless the vehicle came back
      if (!status || (h.event === "Invoiced" && !a.returned)) continue;
      const billedEarlier = h.event === "Delivered" && !!a.invoicedAt && a.invoicedAt < h.at;
      list.push({ date: day(h.at), status: billedEarlier ? "SOLD" : status, event: h.event, details: `${a.allotmentNo}: ${h.details}`, enteredOn: h.at, by: h.by });
    }
  }

  if (soldOn) {
    const rto = logs.find((l) => l.entity === "vehicle RTO");
    const registered = `${v.registrationNo || "Registration no. not entered"}, registered ${formatDate(v.registrationDate)}`;
    if (invoiced) {
      const step3 = invoiced.history.find((h) => h.changes.some((c) => c.startsWith("Step 3")));
      // an allotted vehicle follows the order things were entered, so a back-dated bill does not come before its allotment
      const soldDay = v.allotmentId && step3 ? day(step3.at) : soldOn;
      list.push({ date: soldDay, status: "SOLD", event: "Sold to customer", details: `${v.customerName}, bill ${invoiced.invoiceNo}`, enteredOn: step3?.at, by: step3?.by });
      list.push({ date: v.registrationDate || soldOn, event: "RTO registration", details: registered, enteredOn: step3?.at, by: step3?.by });
    } else list.push({ date: soldOn, status: "SOLD", event: "Sold to customer", details: `${v.customerName}, ${registered}`, enteredOn: rto?.createdAt, by: rto?.actor });
  }
  v.insuranceHistory.forEach((h, i) => {
    const next = v.insuranceHistory[i + 1] ?? { company: v.insuranceCompany, policyNo: v.insurancePolicyNo, expiryDate: v.insuranceExpiryDate };
    list.push({ date: day(h.savedAt), event: "Insurance renewed", details: `${next.company}, policy ${next.policyNo || "—"}, valid till ${formatDate(next.expiryDate)}`, enteredOn: h.savedAt, by: h.savedBy });
  });

  let status = "STOCK";
  let location = "";
  // the history starts at the PDI entry, also when a sale dated before it was entered later
  const [pdiEntry, ...rest] = list;
  return [pdiEntry, ...rest.sort((a, b) => a.date.localeCompare(b.date))]
    .map((e, i) => {
      status = e.status ?? status;
      location = e.location ?? location;
      return { id: String(i), date: e.date, status, location: status === "STOCK" || status === PENDING_DELIVERY ? location : "", event: e.event, details: e.details, enteredOn: e.enteredOn ?? "", by: e.by || "—" };
    })
    .reverse();
}
