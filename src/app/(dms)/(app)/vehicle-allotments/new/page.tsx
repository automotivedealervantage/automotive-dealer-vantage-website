import type { Metadata } from "next";
import { ActionButton } from "@/components/ActionButton";
import Link from "@/components/AppLink";
import { ButtonLink, Card, Details, Notice, PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { caseEntryDate } from "@/lib/vehicleFinance";
import { requireModule } from "@/server/auth/dal";
import { loadScoped, matches, readSP } from "@/server/common";
import { caseCanBeAllotted } from "@/server/modules/vehicleAllotments";
import { createAllotmentAction } from "@/server/modules/vehicleAllotments.actions";
import { activeSaleOf } from "@/server/modules/vehicleBilling";
import { ensureVisible, nameMaps } from "@/server/scope";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Allot a vehicle" };

const LIMIT = 100;

function Search({ vehicle, q, label, placeholder }: { vehicle?: string; q: string; label: string; placeholder: string }) {
  return (
    <Card>
      <form method="get" action="/vehicle-allotments/new" className="filters" role="search" style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        {vehicle && <input type="hidden" name="vehicle" value={vehicle} />}
        <div className="field" style={{ flex: "1 1 280px" }}>
          <label htmlFor="q">{label}</label>
          <input id="q" name="q" className="input" defaultValue={q} maxLength={60} placeholder={placeholder} />
        </div>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>
    </Card>
  );
}

function Choices({ title, heads, rows, empty }: { title: string; heads: string[]; rows: { id: string; cells: string[]; href: string }[]; empty: string }) {
  return (
    <Card title={`${title} (${Math.min(rows.length, LIMIT)}${rows.length > LIMIT ? "+, search to narrow" : ""})`} flush>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={heads.length + 1}>
                  <div className="empty">{empty}</div>
                </td>
              </tr>
            )}
            {rows.slice(0, LIMIT).map((r) => (
              <tr key={r.id}>
                {r.cells.map((c, i) => (
                  <td key={i}>{c || "—"}</td>
                ))}
                <td>
                  <Link className="btn btn-primary btn-sm" href={r.href}>
                    Select
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** Choose an available stock vehicle, then a finance case, then confirm. */
export default async function NewAllotmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("financeTracker");
  const sp = await readSP(searchParams);
  const store = getStore();
  const names = await nameMaps();

  if (!sp.vehicle) {
    const [{ rows: vehicles }, { rows: sales }] = await Promise.all([loadScoped(user, "vehicles"), loadScoped(user, "vehicleSales")]);
    const busy = new Set(sales.filter((s) => s.status !== "Cancelled").map((s) => s.vehicleId));
    const free = vehicles
      .filter((v) => v.status === "STOCK" && !v.allotmentId && !busy.has(v.id))
      .filter((v) => matches(sp.q, v.chassisNo, v.engineNo, v.modelDescription))
      .sort((a, b) => a.billingDate.localeCompare(b.billingDate));
    return (
      <>
        <PageHeader title="Allot a vehicle" description="Step 1: choose an available stock vehicle. Oldest stock first; vehicles allotted or in billing are not listed." back={{ href: "/vehicle-allotments", label: "Vehicle Allotment" }} />
        <Search q={sp.q ?? ""} label="Chassis no., engine no. or model" placeholder="Type part of it" />
        <Choices
          title="Available vehicles"
          heads={["Chassis no.", "Model", "Stock location", "TVSM billing date", "Branch"]}
          rows={free.map((v) => ({ id: v.id, cells: [v.chassisNo, v.modelDescription, v.stockLocation, formatDate(v.billingDate), names.branch.get(v.branchId) ?? ""], href: `/vehicle-allotments/new?vehicle=${v.id}` }))}
          empty="No available vehicle found."
        />
      </>
    );
  }

  const v = ensureVisible(user, await store.get("vehicles", sp.vehicle));
  const sale = await activeSaleOf(v.id);
  const vehicleCard = (
    <Card title="Vehicle">
      <Details
        items={[
          { label: "Chassis no.", value: v.chassisNo },
          { label: "Engine / motor no.", value: v.engineNo },
          { label: "Model", value: v.modelDescription },
          { label: "Stock location", value: v.stockLocation },
          { label: "Branch", value: names.branch.get(v.branchId) },
        ]}
      />
    </Card>
  );
  const header = (description: string, back: { href: string; label: string }) => <PageHeader title="Allot a vehicle" description={description} back={back} />;
  if (v.status !== "STOCK" || v.allotmentId || sale) {
    return (
      <>
        {header("", { href: `/vehicles/${v.id}`, label: v.chassisNo })}
        <Notice kind="warn">{v.allotmentId ? "This vehicle is already allotted." : sale ? `Vehicle Billing ${sale.invoiceNo} is already started for this vehicle.` : `This vehicle is ${v.status}.`}</Notice>
      </>
    );
  }

  if (!sp.case) {
    const { rows: cases } = await loadScoped(user, "financeCases", { dealer: user.role === "SUPER_ADMIN" ? v.dealerId : undefined });
    const open = cases
      .filter(caseCanBeAllotted)
      .filter((c) => matches(sp.q, c.caseNo, c.customerName, c.fatherName, c.mobile))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return (
      <>
        {header("Step 2: choose the customer's finance case. Cancelled, rejected and already allotted cases are not listed.", { href: "/vehicle-allotments/new", label: "Choose another vehicle" })}
        <div className="stack">
          {vehicleCard}
          <Search vehicle={v.id} q={sp.q ?? ""} label="Case ID, customer or mobile" placeholder="Type part of it" />
          <Choices
            title="Finance cases"
            heads={["Case ID", "Entry date", "Customer", "Father's name", "Mobile", "Vehicle type", "Status", "Branch"]}
            rows={open.map((c) => ({ id: c.id, cells: [c.caseNo, formatDate(caseEntryDate(c)), c.customerName, c.fatherName, c.mobile, c.vehicleType, c.status, names.branch.get(c.branchId) ?? ""], href: `/vehicle-allotments/new?vehicle=${v.id}&case=${c.id}` }))}
            empty="No finance case can be allotted. Create the case in Vehicle Finance Tracker first."
          />
        </div>
      </>
    );
  }

  const c = ensureVisible(user, await store.get("financeCases", sp.case));
  return (
    <>
      {header("Step 3: check and save. The vehicle stays in Stock as Allotted / Pending Delivery until its delivery date is entered.", { href: `/vehicle-allotments/new?vehicle=${v.id}`, label: "Choose another case" })}
      <div className="stack">
        {vehicleCard}
        <Card title="Customer (from the finance case)">
          <Details
            items={[
              { label: "Case ID", value: c.caseNo },
              { label: "Customer", value: c.customerName },
              { label: "Father's name", value: c.fatherName },
              { label: "Mobile", value: c.mobile },
              { label: "Vehicle type", value: c.vehicleType },
              { label: "Finance company", value: c.financeCompany },
              { label: "Sales executive", value: c.executiveName },
              { label: "Branch", value: names.branch.get(c.branchId) },
              { label: "Case status", value: c.status, type: "badge" },
            ]}
          />
        </Card>
        {caseCanBeAllotted(c) ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <ActionButton action={createAllotmentAction.bind(null, v.id, c.id)} label="Save allotment" icon="check" variant="primary" size="lg" />
            <ButtonLink href="/vehicle-allotments" size="lg">
              Cancel
            </ButtonLink>
          </div>
        ) : (
          <Notice kind="warn">{c.allotmentId ? "This case already has a vehicle allotted." : `This case is ${c.status}.`}</Notice>
        )}
      </div>
    </>
  );
}
