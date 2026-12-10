import type { Metadata } from "next";
import { StaffShell } from "@/components/staff/StaffShell";
import { StaffPasswordForm } from "@/components/staff/StaffForms";
import { changeEmployeePasswordAction } from "@/server/employee/actions";
import { requireEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "Change password" };

export default async function StaffChangePasswordPage() {
  const ctx = await requireEmployee({ allowTemporary: true });
  const temporary = ctx.login.mustChangePassword;
  return (
    <StaffShell ctx={ctx} active="profile">
      <section className="st-card">
        <h2>{temporary ? "Set your own password" : "Change password"}</h2>
        {temporary && (
          <div className="st-msg info" style={{ marginTop: 0, marginBottom: 14 }}>
            Your manager gave you a temporary password. Choose your own password to continue.
          </div>
        )}
        <StaffPasswordForm action={changeEmployeePasswordAction} temporary={temporary} />
      </section>
    </StaffShell>
  );
}
