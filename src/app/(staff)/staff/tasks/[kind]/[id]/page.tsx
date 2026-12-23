import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/AppLink";
import { Icon } from "@/components/Icon";
import { StaffShell } from "@/components/staff/StaffShell";
import { TaskActions, type TaskAction } from "@/components/staff/TaskActions";
import { formatTimestamp } from "@/lib/dates";
import { money } from "@/lib/format";
import { requireEmployee } from "@/server/employee/session";
import { callFields, closeJobFields, PSF_FIELDS } from "@/server/employee/taskForms";
import { loadTask, TASK_KINDS, TASK_LABELS, type TaskRecord } from "@/server/employee/tasks";
import {
  alertNoteTaskAction,
  callTaskAction,
  closeJobAction,
  completeJobAction,
  jobNoteAction,
  psfTaskAction,
  remarkComplaintTaskAction,
  replyComplaintTaskAction,
  resolveComplaintTaskAction,
  startComplaintTaskAction,
} from "@/server/employee/tasks.actions";

export const metadata: Metadata = { title: "Task" };

/** What the employee can do with this task now. */
function actionsOf(t: TaskRecord, id: string): TaskAction[] {
  if (t.kind === "jobs") {
    const j = t.job;
    if (j.status === "Closed" || j.status === "Cancelled") return [];
    const invoiced = j.invoiceNo ? ` Invoice ${j.invoiceNo}${j.invoiceValue != null ? `, ${money(j.invoiceValue)}` : ""}.` : "";
    return [
      ...(j.jobCompletedDate ? [] : [{ key: "complete", label: "Job complete", icon: "check" as const, text: "The work on this vehicle is finished.", submit: "Mark complete", run: completeJobAction.bind(null, id) }]),
      { key: "close", label: "Close job card", icon: "car", tone: "green", text: `Close it when the vehicle is delivered to the customer. A closed job card cannot be changed.${invoiced}`, submit: "Close & deliver", fields: closeJobFields(j), run: closeJobAction.bind(null, id) },
      { key: "note", label: "Add note", icon: "edit", tone: "ghost", text: "Your branch sees it on the job card.", submit: "Save note", fields: [{ name: "note", label: "Note", type: "textarea", required: true, maxLength: 1000 }], run: jobNoteAction.bind(null, id) },
    ];
  }
  if (t.kind === "complaints") {
    const { status } = t.complaint;
    if (status === "Closed") return [];
    const message = (label: string) => [{ name: "message", label, type: "textarea" as const, required: true }];
    return [
      ...(status === "Open" ? [{ key: "start", label: "Start work", icon: "wrench" as const, text: "The customer sees that the complaint is In Process.", submit: "Start", run: startComplaintTaskAction.bind(null, id) }] : []),
      ...(status === "In Process"
        ? [{ key: "resolve", label: "Mark resolved", icon: "check" as const, tone: "green" as const, text: "The customer then rates and closes the complaint, or opens it again.", submit: "Resolve", fields: [{ name: "remarks", label: "What was done (the customer sees this)", type: "textarea" as const, required: true }], run: resolveComplaintTaskAction.bind(null, id) }]
        : []),
      { key: "reply", label: "Reply to customer", icon: "send", tone: "ghost", text: "The customer sees this in Track Complaint.", submit: "Send reply", fields: message("Reply"), run: replyComplaintTaskAction.bind(null, id) },
      { key: "remark", label: "Internal remark", icon: "lock", tone: "ghost", text: "Only your dealership sees this.", submit: "Save remark", fields: message("Remark"), run: remarkComplaintTaskAction.bind(null, id) },
    ];
  }
  if (t.kind === "alerts") return t.active ? [{ key: "note", label: "Add follow-up", icon: "edit", text: "Your branch sees it on the alert.", submit: "Save", fields: [{ name: "note", label: "What was done", type: "textarea", required: true, maxLength: 1000 }], run: alertNoteTaskAction.bind(null, id) }] : [];
  if (t.kind === "psf") {
    const p = t.psf;
    if (p.status === "Closed") return [];
    return [{ key: "psf", label: "Save feedback", icon: "edit", text: "What the customer told you on the call.", submit: "Save", fields: PSF_FIELDS, defaults: { rating: p.rating === null ? "" : String(p.rating), satisfaction: p.satisfaction ?? "", complaint: p.complaint, status: "Closed" }, run: psfTaskAction.bind(null, id) }];
  }
  if (!t.services.length) return [];
  return [{ key: "call", label: "Log the call", icon: "edit", text: "Saved with today's date in the Service Tracker.", submit: "Save call", fields: callFields(t.services), defaults: { serviceId: t.nextId, mode: "Call" }, run: callTaskAction.bind(null, id) }];
}

export default async function StaffTaskPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const ctx = await requireEmployee();
  const p = await params;
  const kind = TASK_KINDS.find((k) => k === p.kind);
  const id = decodeURIComponent(p.id);
  const task = kind ? await loadTask(ctx, kind, id) : null;
  // finished or given to someone else meanwhile: back to the list
  if (!kind || !task) redirect(kind ? `/staff/tasks?kind=${kind}` : "/staff/tasks");
  const d = task.detail;
  return (
    <StaffShell ctx={ctx} active="tasks">
      <Link href={`/staff/tasks?kind=${kind}`} className="st-back">
        <Icon name="arrowLeft" size={18} /> {TASK_LABELS[kind]}
      </Link>
      <section className="st-card">
        <div className="st-row st-task-head">
          <h1>{d.title}</h1>
          <span className={`st-pill t-${d.tone}`}>{d.status}</span>
        </div>
        {d.text && <p className="st-task-body">{d.text}</p>}
        {d.mobile && (
          <a href={`tel:${d.mobile}`} className="st-btn ghost block">
            <Icon name="phone" size={18} /> Call customer
          </a>
        )}
        <TaskActions actions={actionsOf(task, id)} />
        {kind === "alerts" && (
          <p className="st-muted" style={{ margin: "12px 0 0" }}>
            When the issue is solved, give the proof to your branch: it is marked resolved in the DMS.
          </p>
        )}
      </section>
      <section className="st-card">
        <h2>Details</h2>
        <div className="st-list">
          {d.rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}</b>
              </div>
            ))}
        </div>
      </section>
      {d.history.length > 0 && (
        <section className="st-card">
          <h2>History</h2>
          <ol className="st-history">
            {d.history.map((h, i) => (
              <li key={i}>
                <b>{h.what}</b>
                {h.text && <p>{h.text}</p>}
                <small>
                  {h.by} · {formatTimestamp(h.at)}
                </small>
              </li>
            ))}
          </ol>
        </section>
      )}
    </StaffShell>
  );
}
