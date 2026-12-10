import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { InstallApp } from "@/components/staff/InstallApp";
import { StaffLoginForm } from "@/components/staff/StaffForms";
import { employeeLoginAction } from "@/server/employee/actions";
import { getEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "Log in" };

export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (await getEmployee()) redirect("/staff");
  const sp = await searchParams;
  return (
    <div className="st-login">
      <div className="st-card">
        <div className="st-login-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/staff/icon-192.png" alt="" />
          <h1>ADV Attendance</h1>
          <p className="st-muted">Log in with your Employee ID and the password from your manager.</p>
        </div>
        {sp.out && (
          <div className="st-msg ok" style={{ marginBottom: 12 }}>
            You have logged out.
          </div>
        )}
        <StaffLoginForm action={employeeLoginAction} />
        <p className="st-muted" style={{ marginTop: 16, marginBottom: 0 }}>
          Forgot your password? Ask your branch manager or admin to reset it.
        </p>
        <div style={{ marginTop: 14 }}>
          <InstallApp />
        </div>
      </div>
    </div>
  );
}
