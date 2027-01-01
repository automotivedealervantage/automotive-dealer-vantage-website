import type { Metadata } from "next";
import { EntityForm } from "@/components/EntityForm";
import { EventTable } from "@/components/EventTable";
import { SectionTabs } from "@/components/SectionTabs";
import { Badge, ButtonLink, Card, Details, Notice, PageHeader, SavedNotice } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { canAccess } from "@/lib/permissions";
import { PENDING_DELIVERY, stampIST } from "@/lib/vehicleFinance";
import { requireModule } from "@/server/auth/dal";
import { readSP } from "@/server/common";
import { allotmentTab, deliverySections, returnSections } from "@/server/modules/vehicleAllotments";
import { returnAllotmentAction, saveDeliveryAction } from "@/server/modules/vehicleAllotments.actions";
import { activeSaleOf } from "@/server/modules/vehicleBilling";
import { ensureVisible, nameMaps, userCanSee } from "@/server/scope";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Vehicle allotment" };

export default async function AllotmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("financeTracker");
  const { id } = await params;
  const sp = await readSP(searchParams);
  const store = getStore();
  const a = ensureVisible(user, await store.get("vehicleAllotments", id));
  const over = a.status === "Cancelled / Returned";
  const [names, sale, financeCase] = await Promise.all([nameMaps(), over ? undefined : activeSaleOf(a.vehicleId), store.get("financeCases", a.caseId)]);
  const pending = a.status === PENDING_DELIVERY;
  const tab = allotmentTab({ tab: pending ? "pending" : over ? "returned" : "allotted" });
  return (
    <>
      <PageHeader
        title={`${a.allotmentNo} · ${a.customerName}`}
        description={
          <>
            <Badge value={a.status} /> {a.chassisNo} · {a.modelDescription} · {names.branch.get(a.branchId)} ({names.dealer.get(a.dealerId)})
          </>
        }
        back={{ href: `/vehicle-allotments?tab=${tab.key}`, label: "Vehicle Allotment" }}
        actions={
          <>
            {financeCase && userCanSee(user, financeCase) && (
              <ButtonLink href={`/vehicle-finance/${a.caseId}`} icon="file">
                Finance case {a.caseNo}
              </ButtonLink>
            )}
            <ButtonLink href={`/vehicles/${a.vehicleId}`} icon="car">
              Vehicle
            </ButtonLink>
            {!over && canAccess(user, "vehicleBilling") && (
              <ButtonLink href={sale ? `/vehicle-billing/${sale.id}` : `/vehicle-billing/new?vehicle=${a.vehicleId}`} icon="rupee" variant={pending ? "secondary" : "primary"}>
                Open Existing Vehicle Billing
              </ButtonLink>
            )}
          </>
        }
      />
      {!over && <SavedNotice sp={sp} text={sp.saved === "delivery" ? a.invoiceNo ? "Delivery date saved." : "Delivery date saved. Next, make the bill in Vehicle Billing." : "Vehicle allotted. It stays in Stock as Allotted / Pending Delivery."} />}
      {a.returned && (
        <Notice kind="warn">
          {a.returned.physicalReturn ? "Vehicle returned" : "Allotment cancelled"} on {stampIST(a.returned.at)} by {a.returned.by}. Reason: {a.returned.reason}
          {a.returned.creditNoteNo && `. Credit note / cancellation no. ${a.returned.creditNoteNo}`}
        </Notice>
      )}
      <SectionTabs
        tabs={[
          {
            key: "details",
            label: "Allotment",
            content: (
              <>
                {!over && !a.deliveryDate && (
                  <Card title="Delivery" description={pending ? "Saving the delivery date takes the vehicle out of active Stock and moves it to the Allotment tab." : "This vehicle was billed before its delivery date was entered."}>
                    <EntityForm sections={deliverySections} action={saveDeliveryAction.bind(null, a.id)} submitLabel="Save delivery date" />
                  </Card>
                )}
                <Card title="Customer and vehicle" description="Customer details as they were at the allotment.">
                  <Details
                    items={[
                      { label: "Allotment ID", value: a.allotmentNo },
                      { label: "Allotted on", value: stampIST(a.createdAt) },
                      { label: "Status", value: a.status, type: "badge" },
                      { label: "Delivery date", value: a.deliveryDate && formatDate(a.deliveryDate) },
                      { label: "Customer", value: a.customerName },
                      { label: "Father's name", value: a.fatherName },
                      { label: "Mobile", value: a.mobile },
                      { label: "Finance case", value: a.caseNo },
                      { label: "Vehicle type", value: a.vehicleType },
                      { label: "Finance company", value: a.financeCompany },
                      { label: "Sales executive", value: a.executiveName },
                      { label: "Case branch", value: a.caseBranchName },
                      { label: "Chassis no.", value: a.chassisNo },
                      { label: "Engine / motor no.", value: a.engineNo },
                      { label: "Model", value: a.modelDescription },
                      ...(a.invoiceNo
                        ? [
                            { label: "Invoice no.", value: a.invoiceNo },
                            { label: "Invoice type", value: a.invoiceType },
                            { label: "Invoiced on", value: stampIST(a.invoicedAt) },
                          ]
                        : []),
                    ]}
                  />
                </Card>
              </>
            ),
          },
          {
            key: "history",
            label: "History",
            count: a.history.length,
            content: (
              <Card flush>
                <EventTable events={a.history} />
              </Card>
            ),
          },
          !over && {
            key: "return",
            label: pending ? "Cancel allotment" : "Return to stock",
            content: (
              <Card
                title={pending ? "Cancel allotment" : "Return to stock"}
                description={
                  a.status === "Invoiced"
                    ? "Cancel the invoice or make its credit note first, and enter its number here. The customer, registration and insurance details leave the Vehicle Master; they stay on the cancelled bill."
                    : "The same vehicle becomes available in Stock again. This allotment stays in the Cancelled / Returned list."
                }
              >
                <EntityForm sections={returnSections(a.status)} action={returnAllotmentAction.bind(null, a.id)} submitLabel={pending ? "Cancel allotment" : "Return to stock"} danger />
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}
