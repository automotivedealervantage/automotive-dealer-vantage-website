import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { StaffShell } from "@/components/staff/StaffShell";
import { formatDate, formatTimestamp } from "@/lib/dates";
import { employeeLogoutAction } from "@/server/employee/actions";
import { requireEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "Profile" };

export default async function StaffProfilePage() {
  const ctx = await requireEmployee();
  const e = ctx.employee;
  const rows: [string, string][] = [
    ["Employee name", e.name],
    ["Employee ID", e.employeeCode],
    ["Mobile number", e.mobile || "—"],
    ["Designation", e.designation || "—"],
    ["Department", e.department || "—"],
    ["Dealer", ctx.dealer.name],
    ["Branch", ctx.branch.name],
    ["Date of joining", e.joiningDate ? formatDate(e.joiningDate) : "—"],
    ["Status", e.active ? "Active" : "Inactive"],
    ["Last login", ctx.login.lastLoginAt ? formatTimestamp(ctx.login.lastLoginAt) : "—"],
  ];
  return (
    <StaffShell ctx={ctx} active="profile">
      <section className="st-card">
        <h2>My profile</h2>
        <div className="st-list">
          {rows.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <p className="st-muted" style={{ marginBottom: 0 }}>
          Details are kept by your branch. Ask your manager if something is wrong.
        </p>
      </section>
      <section className="st-card" style={{ display: "grid", gap: 10 }}>
        <Link href="/staff/change-password" className="st-btn ghost block">
          Change password
        </Link>
        <form action={employeeLogoutAction} data-loader="submit">
          <button type="submit" className="st-btn red block">
            Log out
          </button>
        </form>
      </section>
    </StaffShell>
  );
}
