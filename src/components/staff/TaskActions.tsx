"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Icon } from "@/components/Icon";
import type { ActionState, AlertGate } from "@/lib/action-state";
import { isFieldRequired, isFieldVisible, normalizeOptions, type FieldDef, type FormValues } from "@/lib/forms";
import { MAX_REASON, withAlertReason } from "@/lib/vehicleAlerts";

export interface TaskAction {
  key: string;
  label: string;
  icon: Parameters<typeof Icon>[0]["name"];
  tone?: "green" | "ghost";
  /** what will happen, shown above the fields */
  text: string;
  /** button inside the sheet */
  submit: string;
  fields?: FieldDef[];
  defaults?: FormValues;
  run: (prev: ActionState, formData: FormData) => Promise<ActionState>;
}

/** Buttons of one task; each opens a sheet from the bottom. The message stays after the button itself is gone. */
export function TaskActions({ actions }: { actions: TaskAction[] }) {
  const [open, setOpen] = useState<TaskAction | null>(null);
  const [done, setDone] = useState("");
  return (
    <>
      {done && (
        <div className="st-msg ok" role="status">
          {done}
        </div>
      )}
      {actions.length > 0 && (
        <div className="st-actions">
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              className={`st-btn ${a.tone ?? ""}`}
              onClick={() => {
                setDone("");
                setOpen(a);
              }}
            >
              <Icon name={a.icon} size={19} /> {a.label}
            </button>
          ))}
        </div>
      )}
      {open && (
        <Sheet
          action={open}
          onClose={() => setOpen(null)}
          onDone={(message) => {
            setOpen(null);
            setDone(message);
          }}
        />
      )}
    </>
  );
}

function Sheet({ action, onClose, onDone }: { action: TaskAction; onClose: () => void; onDone: (message: string) => void }) {
  const id = useId();
  const [values, setValues] = useState<FormValues>(action.defaults ?? {});
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const sent = useRef<FormData | null>(null);
  const errors = state.fieldErrors ?? {};
  const gate = state.alertGate;

  function send(fd: FormData) {
    start(async () => {
      try {
        const res = await action.run({}, fd);
        if (res.ok) onDone(res.message ?? "Saved.");
        else setState(res);
      } catch {
        setState({ error: "Could not reach the server, so nothing was saved. Check the internet and try again." });
      }
    });
  }

  return (
    <dialog
      className="st-sheet"
      aria-labelledby={`${id}-t`}
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onClose();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          if (gate && sent.current) return send(withAlertReason(sent.current, gate, String(fd.get("alertReasonText") ?? "").trim()));
          sent.current = fd;
          send(fd);
        }}
      >
        <h2 id={`${id}-t`}>{gate ? "This vehicle has active alerts" : action.label}</h2>
        <p className="st-muted">{gate ? "Nothing is saved yet. Write the reason to continue. The alert stays active." : action.text}</p>
        {gate ? (
          <GateReason gate={gate} id={id} />
        ) : (
          (action.fields ?? [])
            .filter((f) => isFieldVisible(f, values))
            .map((f) => {
              const common = {
                id: `${id}-${f.name}`,
                name: f.name,
                required: isFieldRequired(f, values),
                value: values[f.name] ?? "",
                "aria-invalid": errors[f.name] ? true : undefined,
                onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
              };
              return (
                <div className="st-field" key={f.name}>
                  <label htmlFor={common.id}>
                    {f.label}
                    {!common.required && <small> (optional)</small>}
                  </label>
                  {f.type === "select" ? (
                    <select {...common}>
                      <option value="">Select</option>
                      {normalizeOptions(f.options).map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea {...common} rows={4} maxLength={f.maxLength} />
                  ) : (
                    <input {...common} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "money" ? "decimal" : undefined} maxLength={f.maxLength} autoComplete="off" autoCapitalize={f.uppercase ? "characters" : undefined} />
                  )}
                  {f.hint && <small>{f.hint}</small>}
                  {errors[f.name] && <span className="err">{errors[f.name]}</span>}
                </div>
              );
            })
        )}
        {(state.error || gate?.error) && (
          <div className="st-msg err" role="alert">
            {state.error ?? gate?.error}
          </div>
        )}
        <div className="st-two">
          <button type="button" className="st-btn ghost" disabled={pending} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={`st-btn ${action.tone === "green" ? "green" : ""}`} data-busy={pending || undefined} disabled={pending}>
            {pending ? "Saving…" : gate ? "Continue" : action.submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function GateReason({ gate, id }: { gate: AlertGate; id: string }) {
  return (
    <>
      <ul className="st-gate">
        {gate.vehicles.flatMap((v) =>
          v.alerts.map((a) => (
            <li key={a.id}>
              <b>{a.issue}</b>
              <small>
                {a.alertNo} · {a.department} / {a.employee}
              </small>
            </li>
          )),
        )}
      </ul>
      <div className="st-field">
        <label htmlFor={`${id}-reason`}>Reason</label>
        <textarea id={`${id}-reason`} name="alertReasonText" rows={3} maxLength={MAX_REASON} required />
      </div>
    </>
  );
}
