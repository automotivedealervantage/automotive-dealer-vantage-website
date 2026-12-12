"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Own password change (current + new + confirm). */
export function StaffPasswordForm({ action, temporary }: { action: Action; temporary: boolean }) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const e = state.fieldErrors ?? {};
  const field = (name: string, label: string, auto: string, hint?: string) => (
    <div className="st-field">
      <label htmlFor={`cp-${name}`}>{label}</label>
      <input id={`cp-${name}`} name={name} type="password" autoComplete={auto} required maxLength={128} />
      {hint && <small>{hint}</small>}
      {e[name] && <span className="err">{e[name]}</span>}
    </div>
  );
  return (
    <form action={formAction}>
      {field("currentPassword", temporary ? "Temporary password (from your manager)" : "Current password", "current-password")}
      {field("newPassword", "New password", "new-password", "At least 8 characters with letters and numbers.")}
      {field("confirmPassword", "Confirm new password", "new-password")}
      {state.error && !Object.keys(e).length && (
        <div className="st-msg err" role="alert" style={{ marginBottom: 12 }}>
          {state.error}
        </div>
      )}
      <button data-busy={pending || undefined} type="submit" className="st-btn block" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
