import type { Metadata } from "next";
import { ListLayout } from "@/components/ListLayout";
import { requireModule } from "@/server/auth/dal";
import { formScope, readSP } from "@/server/common";
import { CASE_AGE_BANDS, CASE_STATUSES, FI_STATUSES, FINANCE_VEHICLE_TYPES, financeCaseColumns, listFinanceCases, PATH } from "@/server/modules/vehicleFinance";

export const metadata: Metadata = { title: "Vehicle Finance Tracker" };

export default async function FinanceTrackerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("financeTracker");
  const sp = await readSP(searchParams);
  const [{ rows, stats, companies, executives }, scope] = await Promise.all([listFinanceCases(user, sp), formScope(user)]);
  return (
    <ListLayout
      title="Vehicle Finance Tracker"
      description="DP, FI and finance credit of every customer. The cards and the list follow the same filters; click a card to open its cases."
      path={PATH}
      sp={sp}
      exportKey="vehicle-finance"
      newHref={`${PATH}/new`}
      newLabel="New finance case"
      stats={stats}
      scopeMode={scope.mode}
      scope={scope.options}
      search="Case ID, customer, father's name, mobile"
      date="Entry date"
      selects={[
        { name: "company", label: "Finance company", options: companies },
        { name: "executive", label: "Sales executive", options: executives },
        { name: "type", label: "Vehicle type", options: FINANCE_VEHICLE_TYPES },
        { name: "fi", label: "FI status", options: FI_STATUSES },
        { name: "status", label: "Case status", options: CASE_STATUSES },
        { name: "due", label: "Payment", options: [{ value: "Pending", label: "Payment pending" }] },
        { name: "age", label: "Case age", options: CASE_AGE_BANDS },
      ]}
      columns={financeCaseColumns}
      rows={rows}
      emptyText="No finance cases for these filters."
    />
  );
}
