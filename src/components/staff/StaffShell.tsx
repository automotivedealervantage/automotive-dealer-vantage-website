import Link from "@/components/AppLink";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import type { EmployeeContext } from "@/server/employee/session";

const TABS = [
  { key: "home", href: "/staff", label: "Home", icon: "dashboard" },
  { key: "attendance", href: "/staff/attendance", label: "Attendance", icon: "calendar" },
  { key: "salary", href: "/staff/salary", label: "Salary slip", icon: "rupee" },
  { key: "profile", href: "/staff/profile", label: "Profile", icon: "user" },
] as const;

/** Header + bottom tab bar of the employee app. */
export function StaffShell({ ctx, active, children }: { ctx: EmployeeContext; active: (typeof TABS)[number]["key"]; children: ReactNode }) {
  return (
    <div className="st-app">
      <header className="st-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/staff/icon-192.png" alt="" />
        <div className="st-top-title">
          <strong>
            {ctx.employee.name} ({ctx.employee.employeeCode})
          </strong>
          <span>
            {ctx.branch.name} · {ctx.dealer.name}
          </span>
        </div>
      </header>
      <main className="st-main">{children}</main>
      <nav className="st-nav" aria-label="App">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} className={t.key === active ? "is-active" : undefined} aria-current={t.key === active ? "page" : undefined}>
            <Icon name={t.icon} size={22} />
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
