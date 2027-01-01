import type { Metadata } from "next";
import { ListLayout } from "@/components/ListLayout";
import { Tabs } from "@/components/ui";
import { requireModule } from "@/server/auth/dal";
import { formScope, readSP } from "@/server/common";
import { ALLOTMENT_TABS, allotmentColumns, allotmentTab, listAllotments } from "@/server/modules/vehicleAllotments";

export const metadata: Metadata = { title: "Vehicle Allotment" };

export default async function AllotmentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("financeTracker");
  const sp = await readSP(searchParams);
  const [{ rows, stats }, scope] = await Promise.all([listAllotments(user, sp), formScope(user)]);
  const tab = allotmentTab(sp);
  return (
    <ListLayout
      title="Vehicle Allotment"
      description="Stock vehicles given to finance cases. Open a row to enter the delivery date, go to billing, or cancel the allotment."
      path="/vehicle-allotments"
      sp={sp}
      exportKey="vehicle-allotments"
      newHref="/vehicle-allotments/new"
      newLabel="Allot a vehicle"
      stats={stats}
      before={<Tabs items={ALLOTMENT_TABS.map((t) => ({ key: t.key, label: t.label, href: `/vehicle-allotments?tab=${t.key}` }))} active={tab.key} />}
      hiddenFilters={{ tab: tab.key }}
      scopeMode={scope.mode}
      scope={scope.options}
      search="Allotment, case, chassis, model, customer, mobile, invoice"
      date={tab.key === "pending" ? undefined : "Delivery date"}
      selects={tab.key === "allotted" ? [{ name: "status", label: "Status", options: tab.statuses }] : []}
      columns={allotmentColumns(sp)}
      rows={rows}
      emptyText="No vehicles here for these filters."
    />
  );
}
