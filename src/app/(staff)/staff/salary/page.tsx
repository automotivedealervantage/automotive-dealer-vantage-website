import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/AppLink";
import { StaffShell } from "@/components/staff/StaffShell";
import { monthName } from "@/lib/attendance";
import { money } from "@/lib/format";
import { featureOn } from "@/lib/permissions";
import { ownSlips } from "@/server/employee/data";
import { requireEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "My Salary Slip" };

export default async function StaffSalaryPage() {
  const ctx = await requireEmployee();
  if (!featureOn(ctx.dealer.modulesOff, "payroll")) redirect("/staff");
  const slips = await ownSlips(ctx);
  return (
    <StaffShell ctx={ctx} active="salary">
      <section className="st-card">
        <h2>My Salary</h2>
        <p className="st-muted" style={{ marginTop: 0 }}>
          Monthly salary {ctx.employee.salary != null ? money(ctx.employee.salary) : "not set"} · per day salary = monthly salary ÷ actual working days (weekly offs are paid and not counted); a full-day absence or leave deducts one day, a half day half a day. Work on a weekly off and incentives are added; advances of the month are taken off.
        </p>
        {slips.length === 0 ? (
          <p className="st-muted">No salary slip yet. A slip appears here after the month&apos;s payroll is finalised.</p>
        ) : (
          <div className="st-list">
            {slips.map((s) => (
              <div key={s.id}>
                <Link href={`/staff/salary/${s.month}`} style={{ fontWeight: 600, textDecoration: "none" }}>
                  {monthName(s.month)}
                </Link>
                <b>Net {money(s.netSalary)}</b>
                <small className="st-muted">{s.paymentStatus === "Paid" ? `Paid on ${s.paidOn}` : "Payment pending"}</small>
              </div>
            ))}
          </div>
        )}
      </section>
    </StaffShell>
  );
}
