import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { notFound, redirect } from "next/navigation";
import { slipEmployeeRows, SlipFooter, slipRows } from "@/components/payroll/SlipView";
import { StaffShell } from "@/components/staff/StaffShell";
import { isMonth, monthName } from "@/lib/attendance";
import { money } from "@/lib/format";
import { featureOn } from "@/lib/permissions";
import { requireEmployee } from "@/server/employee/session";
import { salarySlipId } from "@/server/modules/attendance";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Salary slip" };

export default async function StaffSlipPage({ params }: { params: Promise<{ month: string }> }) {
  const ctx = await requireEmployee();
  if (!featureOn(ctx.dealer.modulesOff, "payroll")) redirect("/staff");
  const { month } = await params;
  if (!isMonth(month)) notFound();
  // own slip only: the id is built from the session's branch + employee
  const slip = await getStore().get("salarySlips", salarySlipId(ctx.branch.id, ctx.employee.id, month));
  if (!slip || slip.status !== "Final" || slip.employeeId !== ctx.employee.id) notFound();
  return (
    <StaffShell ctx={ctx} active="salary">
      <section className="st-card">
        <div className="st-row">
          <h2>Salary slip · {monthName(month)}</h2>
          <Link href="/staff/salary" className="st-muted">
            All slips
          </Link>
        </div>
        <div className="st-list">
          {slipEmployeeRows(slip).map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </section>
      <section className="st-card">
        <h2>Attendance &amp; salary</h2>
        <div className="st-list">
          {slipRows(slip).map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <div className="st-net">
            <span>Net salary</span>
            <b>{money(slip.netSalary)}</b>
          </div>
        </div>
        <p className="st-muted" style={{ fontSize: 12 }}>
          <SlipFooter s={slip} />
        </p>
        <a className="st-btn block" href={`/staff/salary/${month}/pdf`} target="_blank" rel="noopener">
          View / download PDF
        </a>
      </section>
    </StaffShell>
  );
}
