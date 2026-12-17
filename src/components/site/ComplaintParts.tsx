import type { ReactNode } from "react";

/** Small pieces shared by the Create and Track forms of the complaint page. */

export type Errors = Record<string, string>;
type Failure = { error: string; fieldErrors?: Errors };

/** Runs one server action; a lost connection becomes a readable message. */
export async function call<T extends object>(run: () => Promise<T | Failure>): Promise<T | Failure> {
  try {
    return await run();
  } catch {
    return { error: "The connection was lost. Please check your internet and try again." };
  }
}

/** The signed proof stays in this browser tab only, so a refresh does not ask for the details again. */
const KEEP = "adv-complaint-";
export function keepProof(kind: "ticket" | "vehicle", token: string) {
  try {
    if (token) sessionStorage.setItem(KEEP + kind, token);
    else sessionStorage.removeItem(KEEP + kind);
  } catch {
    // storage blocked by the browser: the page works, only a refresh starts again
  }
}
export function keptProof(kind: "ticket" | "vehicle"): string {
  try {
    return sessionStorage.getItem(KEEP + kind) ?? "";
  } catch {
    return "";
  }
}
export const TIMED_OUT = "For your safety this page has timed out. Please enter your details again.";

export function Loading() {
  return (
    <p className="cmp-card" role="status">
      Loading…
    </p>
  );
}

export const failed = (r: object): r is Failure => "error" in r;
export const val = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export function Field({ id, label, required, hint, error, children }: { id: string; label: string; required?: boolean; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className={`cmp-field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
      {(error || hint) && (
        <small className={error ? "cmp-error" : undefined} id={`${id}-msg`}>
          {error || hint}
        </small>
      )}
    </div>
  );
}

export function Problem({ text }: { text: string }) {
  return text ? (
    <p className="cmp-alert" role="alert">
      {text}
    </p>
  ) : null;
}

export function Facts({ items }: { items: [string, string][] }) {
  return (
    <dl className="cmp-facts">
      {items
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** Registration and frame number of the vehicle check. */
export function VehicleFields() {
  return (
    <>
      <Field id="registrationNo" label="Vehicle registration number" required hint="For example MH12AB1234">
        <input id="registrationNo" name="registrationNo" required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="registrationNo-msg" />
      </Field>
      <Field id="frameNo" label="Frame / chassis number" required hint="Printed on your RC and on the vehicle">
        <input id="frameNo" name="frameNo" required maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-describedby="frameNo-msg" />
      </Field>
    </>
  );
}
