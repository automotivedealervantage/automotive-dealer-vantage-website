import type { Metadata } from "next";
import Link from "next/link";
import { StaffShell } from "@/components/staff/StaffShell";
import { monthName } from "@/lib/attendance";
import { money } from "@/lib/format";
import { ownSlips } from "@/server/employee/data";
import { requireEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "My Salary Slip" };

export default async function StaffSalaryPage() {
  const ctx = await requireEmployee();
  const slips = await ownSlips(ctx);
  return (
    <StaffShell ctx={ctx} active="salary">
      <section className="st-card">
        <h2>My Salary Slips</h2>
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
              </div>
            ))}
          </div>
        )}
      </section>
    </StaffShell>
  );
}
