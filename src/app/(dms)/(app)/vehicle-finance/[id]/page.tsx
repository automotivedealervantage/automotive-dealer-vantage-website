import type { Metadata } from "next";
import { EntityForm } from "@/components/EntityForm";
import { EventTable } from "@/components/EventTable";
import { SectionTabs } from "@/components/SectionTabs";
import { Badge, ButtonLink, Card, Details, Notice, PageHeader, SavedNotice } from "@/components/ui";
import { formatDate, todayIST } from "@/lib/dates";
import { money } from "@/lib/format";
import { caseAge, caseDues, isEnded, stampIST } from "@/lib/vehicleFinance";
import { requireModule } from "@/server/auth/dal";
import { readSP } from "@/server/common";
import { casePaymentSections, endCaseSections, financeCompanies, financialSections, noteSections, PATH } from "@/server/modules/vehicleFinance";
import { addCaseNoteAction, addCasePaymentAction, endCaseAction, saveFinancialsAction } from "@/server/modules/vehicleFinance.actions";
import { ensureVisible, nameMaps, userCanSee } from "@/server/scope";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Finance case" };

export default async function FinanceCasePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireModule("financeTracker");
  const { id } = await params;
  const sp = await readSP(searchParams);
  const store = getStore();
  const c = ensureVisible(user, await store.get("financeCases", id));
  const [names, companies, allotment] = await Promise.all([nameMaps(), financeCompanies(c.dealerId), c.allotmentId ? store.get("vehicleAllotments", c.allotmentId) : null]);
  const due = caseDues(c);
  const ended = isEnded(c);
  const first = !c.totalValue;
  const age = caseAge(c, todayIST());
  const fiEvents = c.history.filter((h) => h.event === "FI status");
  const allotmentLink = allotment && userCanSee(user, allotment) && (
    <ButtonLink href={`/vehicle-allotments/${allotment.id}`} icon="tag">
      Allotment {allotment.allotmentNo}
    </ButtonLink>
  );

  const amounts = (
    <Details
      items={[
        { label: "Vehicle total value", value: first ? "" : c.totalValue, type: "money" },
        { label: "Finance company", value: c.financeCompany },
        { label: "FI status", value: c.fiStatus },
        { label: "DP share", value: c.dpShare, type: "money" },
        { label: "DP credit", value: c.dpCredit, type: "money" },
        { label: "DP due", value: due.dpDue, type: "money" },
        { label: "Finance share", value: c.financeShare, type: "money" },
        { label: "Finance credit", value: c.financeCredit, type: "money" },
        { label: "Finance due", value: due.financeDue, type: "money" },
        { label: "Total due", value: <b>{money(due.totalDue)}</b> },
        { label: "Financial remarks", value: c.financialRemarks },
      ]}
    />
  );

  return (
    <>
      <PageHeader
        title={`${c.caseNo} · ${c.customerName}`}
        description={
          <>
            <Badge value={c.status} /> Case age {age} {age === 1 ? "day" : "days"} · {c.vehicleType} · {names.branch.get(c.branchId)} ({names.dealer.get(c.dealerId)})
          </>
        }
        back={{ href: PATH, label: "Vehicle Finance Tracker" }}
        actions={allotmentLink}
      />
      <SavedNotice sp={sp} text="Case created. Enter its amounts in Financial details when they are known." />
      {ended && (
        <Notice kind="warn">
          Case {c.status.toLowerCase()} on {formatDate(c.endedOn)}. Reason: {c.endReason}
        </Notice>
      )}
      <SectionTabs
        tabs={[
          {
            key: "overview",
            label: "Overview",
            content: (
              <Card title="Case">
                <Details
                  items={[
                    { label: "Case ID", value: c.caseNo },
                    { label: "Created", value: stampIST(c.createdAt) },
                    { label: "Status", value: c.status, type: "badge" },
                    { label: "Case age", value: `${age} ${age === 1 ? "day" : "days"}` },
                    { label: "Customer", value: c.customerName },
                    { label: "Father's name", value: c.fatherName },
                    { label: "Mobile", value: c.mobile },
                    { label: "Vehicle type", value: c.vehicleType },
                    { label: "Sales executive", value: c.executiveName },
                    { label: "Branch", value: names.branch.get(c.branchId) },
                    { label: "Finance company", value: c.financeCompany },
                    { label: "Total due", value: first ? "" : due.totalDue, type: "money" },
                    { label: "Vehicle allotment", value: allotment ? `${allotment.allotmentNo} (${allotment.status})` : "Not allotted" },
                    { label: "Initial remarks", value: c.remarks },
                  ]}
                />
              </Card>
            ),
          },
          {
            key: "financial",
            label: "Financial details",
            content: (
              <>
                {!first && <Card title="Amounts">{amounts}</Card>}
                {!ended && (
                  <Card title={first ? "Enter financial details" : "Change financial details"} description={first ? undefined : "Receipts are entered in Payments. Every change is kept in Activity history."}>
                    <EntityForm
                      sections={financialSections(first)}
                      defaults={{
                        totalValue: first ? "" : String(c.totalValue),
                        dpShare: first ? "" : String(c.dpShare),
                        financeShare: first ? "" : String(c.financeShare),
                        financeCompany: c.financeCompany,
                        fiStatus: c.fiStatus,
                        financialRemarks: c.financialRemarks,
                      }}
                      dynamicOptions={{ financeCompany: companies.map((n) => ({ value: n, label: n })) }}
                      action={saveFinancialsAction.bind(null, c.id, first)}
                      submitLabel="Save financial details"
                    />
                  </Card>
                )}
                {fiEvents.length > 0 && (
                  <Card title="FI history" flush>
                    <EventTable events={fiEvents} />
                  </Card>
                )}
              </>
            ),
          },
          {
            key: "payments",
            label: "Payments",
            count: c.payments.length,
            content: (
              <>
                {first ? (
                  <Notice kind="info">Save the financial details first.</Notice>
                ) : (
                  <Card title={ended ? "Record a refund" : "Record a payment"} description={`DP due ${money(due.dpDue)} · Finance due ${money(due.financeDue)}. The date and time are automatic.`}>
                    <EntityForm sections={casePaymentSections(ended)} action={addCasePaymentAction.bind(null, c.id)} submitLabel="Save entry" clearOnSuccess={["kind", "type", "amount", "mode", "reference", "paymentRemarks"]} />
                  </Card>
                )}
                {(["DP", "Finance"] as const).map((kind) => {
                  const list = c.payments.filter((p) => p.kind === kind);
                  return (
                    <Card key={kind} title={`${kind} entries (${list.length})`} description={`Received ${money(kind === "DP" ? c.dpCredit : c.financeCredit)}`} flush>
                      <div className="table-wrap">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>Date and time</th>
                              <th>Entry</th>
                              <th className="num">Amount</th>
                              <th>Mode</th>
                              <th>Reference</th>
                              <th>Remarks / reason</th>
                              <th>By</th>
                            </tr>
                          </thead>
                          <tbody>
                            {list.length === 0 && (
                              <tr>
                                <td colSpan={7} className="text-mute">
                                  No entries yet.
                                </td>
                              </tr>
                            )}
                            {[...list].reverse().map((p, i) => (
                              <tr key={i}>
                                <td>{stampIST(p.at)}</td>
                                <td>{p.type}</td>
                                <td className="num">{p.type === "Reversal / Refund" ? `− ${money(p.amount)}` : money(p.amount)}</td>
                                <td>{p.mode || "—"}</td>
                                <td>{p.reference || "—"}</td>
                                <td className="wrap">{p.remarks || "—"}</td>
                                <td>{p.by}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  );
                })}
              </>
            ),
          },
          {
            key: "notes",
            label: "Notes",
            count: c.notes.length,
            content: (
              <>
                <Card title="Add a note">
                  <EntityForm sections={noteSections} action={addCaseNoteAction.bind(null, c.id)} submitLabel="Add note" clearOnSuccess={["note"]} />
                </Card>
                {c.notes.length > 0 && (
                  <Card title="Notes" flush>
                    <div className="table-wrap">
                      <table className="table">
                        <thead>
                          <tr>
                            <th>Date and time</th>
                            <th>Note</th>
                            <th>By</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...c.notes].reverse().map((n, i) => (
                            <tr key={i}>
                              <td>{stampIST(n.at)}</td>
                              <td className="wrap" style={{ whiteSpace: "pre-wrap" }}>
                                {n.text}
                              </td>
                              <td>{n.by}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                )}
              </>
            ),
          },
          {
            key: "history",
            label: "Activity history",
            count: c.history.length,
            content: (
              <Card title="Activity history" description="Written by the system. Newest first." flush>
                <EventTable events={c.history} />
              </Card>
            ),
          },
          !ended && {
            key: "end",
            label: "Cancel / Reject",
            content: c.allotmentId ? (
              <Notice kind="warn">A vehicle is allotted to this case. Cancel the allotment or return the vehicle before cancelling or rejecting the case.</Notice>
            ) : (
              <Card title="Cancel or reject this case" description="Payments, balances, notes and history are kept. A refund can still be entered in Payments.">
                <EntityForm sections={endCaseSections} action={endCaseAction.bind(null, c.id)} submitLabel="Save" danger />
              </Card>
            ),
          },
        ]}
      />
    </>
  );
}
