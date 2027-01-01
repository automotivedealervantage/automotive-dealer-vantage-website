import type { Metadata } from "next";
import { EntityForm } from "@/components/EntityForm";
import { Card, PageHeader } from "@/components/ui";
import { requireModule } from "@/server/auth/dal";
import { formScope } from "@/server/common";
import { caseSections, PATH, salesExecutiveOptions } from "@/server/modules/vehicleFinance";
import { createFinanceCaseAction } from "@/server/modules/vehicleFinance.actions";

export const metadata: Metadata = { title: "New finance case" };

export default async function NewFinanceCasePage() {
  const user = await requireModule("financeTracker");
  const [scope, executiveId] = await Promise.all([formScope(user), salesExecutiveOptions(user)]);
  return (
    <>
      <PageHeader title="New finance case" back={{ href: PATH, label: "Vehicle Finance Tracker" }} description="Basic details only. The Case ID and entry time are automatic; DP, finance and FI are entered later inside the case." />
      <Card>
        <EntityForm sections={caseSections} scope={scope} dynamicOptions={{ executiveId }} action={createFinanceCaseAction} submitLabel="Create case" cancelHref={PATH} />
      </Card>
    </>
  );
}
