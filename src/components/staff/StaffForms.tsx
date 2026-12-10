"use client";

import { useActionState } from "react";
import { initialActionState, type ActionState } from "@/lib/action-state";

type Action = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** Employee ID + password. */
export function StaffLoginForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction}>
      <div className="st-field">
        <label htmlFor="sl-id">Employee ID</label>
        <input id="sl-id" name="employeeId" autoComplete="username" autoCapitalize="characters" spellCheck={false} required maxLength={40} placeholder="e.g. DHAR01" />
      </div>
      <div className="st-field">
        <label htmlFor="sl-pw">Password</label>
        <input id="sl-pw" name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </div>
      {state.error && (
        <div className="st-msg err" role="alert" style={{ marginBottom: 12 }}>
          {state.error}
        </div>
      )}
      <button type="submit" className="st-btn block" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}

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
      <button type="submit" className="st-btn block" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
