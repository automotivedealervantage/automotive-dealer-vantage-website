import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { attendanceSettingsOf, punchDeadlines } from "@/lib/attendance";
import { todayIST } from "@/lib/dates";
import { featureOn } from "@/lib/permissions";
import { kindsFor } from "@/server/employee/tasks";
import { attendanceRecordId } from "@/server/modules/attendance";
import { getStore } from "@/server/store";
import { PunchReminder } from "./PunchReminder";
import type { EmployeeContext } from "@/server/employee/session";

const TABS = [
  { key: "home", href: "/staff", label: "Home", icon: "dashboard" },
  { key: "tasks", href: "/staff/tasks", label: "Tasks", icon: "clipboard" },
  { key: "attendance", href: "/staff/attendance", label: "Attendance", icon: "calendar" },
  { key: "salary", href: "/staff/salary", label: "Salary", icon: "rupee" },
  { key: "profile", href: "/staff/profile", label: "Profile", icon: "user" },
] as const;

/** Header + bottom tab bar of the employee app. */
export async function StaffShell({ ctx, active, deadlines, children }: { ctx: EmployeeContext; active: (typeof TABS)[number]["key"]; /** given by a page that already read today's attendance */ deadlines?: ReturnType<typeof punchDeadlines>; children: ReactNode }) {
  const date = todayIST();
  const due = deadlines ?? punchDeadlines(attendanceSettingsOf(ctx.branch), await getStore().get("attendance", attendanceRecordId(ctx.branch.id, ctx.employee.id, date)), date);
  // only what the dealer has
  const tabs = TABS.filter((t) => (t.key === "salary" ? featureOn(ctx.dealer.modulesOff, "payroll") : t.key === "tasks" ? kindsFor(ctx).length > 0 : true));
  return (
    <div className="st-app">
      <PunchReminder employeeId={ctx.employee.id} date={date} inBy={due.in} outBy={due.out} serverNow={new Date().toISOString()} />
      <header className="st-top">
        <span className="st-avatar" aria-hidden="true">
          {ctx.employee.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join("")
            .toUpperCase()}
        </span>
        <div className="st-top-title">
          <strong>{ctx.employee.name}</strong>
          <span>
            {ctx.employee.employeeCode} · {ctx.branch.name} · {ctx.dealer.name}
          </span>
        </div>
      </header>
      <main className="st-main">{children}</main>
      <nav className="st-nav" aria-label="App">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} className={t.key === active ? "is-active" : undefined} aria-current={t.key === active ? "page" : undefined}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
