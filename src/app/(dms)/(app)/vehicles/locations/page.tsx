import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataTable } from "@/components/DataTable";
import { EntityForm } from "@/components/EntityForm";
import { ButtonLink, Card, PageHeader, SavedNotice } from "@/components/ui";
import type { Column } from "@/lib/table";
import { requireModule } from "@/server/auth/dal";
import { readSP } from "@/server/common";
import { billingDealerId, canEditMasters } from "@/server/modules/vehicleBilling";
import { stockLocationSections, stockLocations } from "@/server/modules/vehicles";
import { saveStockLocationAction } from "@/server/modules/vehicles.actions";
import { getStore } from "@/server/store";
import { DealerPicker } from "../../vehicle-billing/masters/DealerPicker";

export const metadata: Metadata = { title: "Stock locations" };

const columns: Column[] = [
  { key: "name", label: "Stock location", link: true },
  { key: "status", label: "Status", type: "badge" },
];

/** The dealer's stock locations, offered on PDI entry and on the vehicle. */
export default async function StockLocationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("vehicles");
  const sp = await readSP(searchParams);
  const dealerId = billingDealerId(user, sp.dealer);
  const header = <PageHeader title="Stock locations" description="The list offered on PDI entry and on a vehicle. A changed name also changes on the vehicles at that location; an inactive location is no longer offered." back={{ href: "/vehicles/stock", label: "Stock Vehicles" }} />;
  if (!dealerId) {
    const dealers = (await getStore().list("dealers")).sort((a, b) => a.name.localeCompare(b.name));
    return (
      <>
        {header}
        <DealerPicker dealers={dealers} value="" path="/vehicles/locations" />
      </>
    );
  }
  const canEdit = canEditMasters(user);
  const list = await stockLocations(dealerId);
  const editing = canEdit && sp.name ? list.find((l) => l.name === sp.name) : undefined;
  if (canEdit && sp.name && !editing) notFound();
  const base = `/vehicles/locations?dealer=${dealerId}`;
  return (
    <>
      {header}
      <SavedNotice sp={sp} />
      <div className="stack">
        {canEdit && (
          <Card title={editing ? `Edit ${editing.name}` : "Add stock location"} actions={editing && <ButtonLink href={base}>Add new instead</ButtonLink>}>
            <EntityForm
              key={editing?.name ?? "new"}
              sections={stockLocationSections}
              defaults={{ name: editing?.name ?? "", active: editing && !editing.active ? "Inactive" : "Active" }}
              action={saveStockLocationAction.bind(null, dealerId, editing?.name ?? "")}
              submitLabel={editing ? "Save changes" : "Add location"}
            />
          </Card>
        )}
        <Card title={`Stock locations (${list.length})`} flush>
          <DataTable columns={columns} rows={list.map((l) => ({ id: l.name, href: canEdit ? `${base}&name=${encodeURIComponent(l.name)}` : undefined, name: l.name, status: l.active ? "Active" : "Inactive" }))} />
        </Card>
      </div>
    </>
  );
}
