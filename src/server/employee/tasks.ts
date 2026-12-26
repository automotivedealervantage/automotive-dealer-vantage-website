import "server-only";
import { formatDate, formatTimestamp, todayIST } from "@/lib/dates";
import { featureOn, type ModuleKey, type SessionUser } from "@/lib/permissions";
import { serviceLabel, serviceStatus } from "@/lib/rules";
import type { Complaint, JobCard, PsfRecord, ServiceCall } from "@/lib/types";
import { JOB_CARD_STATUSES } from "@/lib/wpr";
import { complaintEvents } from "@/server/modules/complaints";
import { loadServiceData } from "@/server/modules/service";
import { getStore } from "@/server/store";
import { employeeAlerts } from "./alerts";
import type { EmployeeContext } from "./session";

/**
 * "Tasks" of the employee app: work given to the logged-in employee. Every
 * list and every record is checked against the employee's own id (or, for a
 * CRE, the branch's follow-ups that no other CRE has). The details are only
 * shown; what can be changed is in tasks.actions.ts.
 */

export const TASK_KINDS = ["jobs", "complaints", "alerts", "calls", "psf"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const TASK_LABELS: Record<TaskKind, string> = { jobs: "Job cards", complaints: "Complaints", alerts: "Alerts", calls: "Service calls", psf: "PSF calls" };

const TASK_MODULE: Record<TaskKind, ModuleKey> = { jobs: "jobCards", complaints: "complaints", alerts: "vehicleAlerts", calls: "serviceTracker", psf: "psf" };

/** Kinds this employee can have, of the modules the dealer has: job cards go to technicians and service advisors, customer calls to CREs. */
export function kindsFor(ctx: EmployeeContext): TaskKind[] {
  const d = ctx.employee.designation;
  const kinds: TaskKind[] = [...(d === "Technician" || d === "Service Advisor" ? (["jobs"] as const) : d === "CRE" ? (["psf", "calls"] as const) : []), "complaints", "alerts"];
  return kinds.filter((k) => featureOn(ctx.dealer.modulesOff, TASK_MODULE[k]));
}

export interface TaskLine {
  id: string;
  title: string;
  sub: string;
  note: string;
  status: string;
  tone: string;
}

/** The employee as the author of a change: branch rights only for the record's branch, and no department. */
export const actorOf = (ctx: EmployeeContext, branchId = ctx.employee.branchId): SessionUser => ({
  uid: ctx.employee.id,
  role: "BRANCH",
  department: null,
  dealerId: ctx.dealer.id,
  branchId,
  username: `${ctx.employee.employeeCode} (employee app)`,
  displayName: ctx.employee.name,
  dealerName: ctx.dealer.name,
  branchName: ctx.branch.name,
  off: ctx.dealer.modulesOff,
});

const DONE = ["Closed", "Cancelled"];
const TONES: Record<string, string> = { Allocated: "blue", "Job Complete": "purple", Invoiced: "orange", Closed: "green", Open: "red", "In Process": "orange", Resolved: "green", Overdue: "red", "Due today": "orange", Due: "orange" };
export const taskTone = (status: string) => TONES[status] ?? "gray";
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" · ");

export const ownsJob = (ctx: EmployeeContext, j: JobCard) => j.branchId === ctx.employee.branchId && (j.technicianId === ctx.employee.id || j.serviceAdvisorId === ctx.employee.id);
const ownsPsf = (ctx: EmployeeContext, p: PsfRecord) => ctx.employee.designation === "CRE" && p.branchId === ctx.employee.branchId && p.active && (!p.creId || p.creId === ctx.employee.id);

async function openJobs(ctx: EmployeeContext): Promise<JobCard[]> {
  const { id, branchId, designation } = ctx.employee;
  const mine = designation === "Technician" ? { technicianId: id } : designation === "Service Advisor" ? { serviceAdvisorId: id } : null;
  if (!mine) return [];
  // by status, so finished job cards are never read
  const lists = await Promise.all(JOB_CARD_STATUSES.filter((s) => !DONE.includes(s)).map((status) => getStore().list("jobCards", { dealerId: ctx.dealer.id, branchId, status, ...mine })));
  return lists.flat().sort((a, b) => a.jobCardDate.localeCompare(b.jobCardDate));
}

async function openComplaints(ctx: EmployeeContext): Promise<Complaint[]> {
  const lists = await Promise.all((["Open", "In Process"] as const).map((status) => getStore().list("complaints", { dealerId: ctx.dealer.id, assignedId: ctx.employee.id, status })));
  return lists
    .flat()
    .filter((c) => !c.central)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

async function openPsf(ctx: EmployeeContext): Promise<PsfRecord[]> {
  const list = await getStore().list("psf", { dealerId: ctx.dealer.id, branchId: ctx.employee.branchId, status: "Open" });
  return list.filter((p) => ownsPsf(ctx, p)).sort((a, b) => a.closedDate.localeCompare(b.closedDate));
}

/** Customers to call now: service due or missed, no later follow-up fixed and not called today. */
async function dueCalls(ctx: EmployeeContext): Promise<TaskLine[]> {
  const today = todayIST();
  const { vehicles, entriesBy, calls } = await loadServiceData(actorOf(ctx), {});
  const last = new Map<string, ServiceCall>();
  for (const c of [...calls].sort((a, b) => a.callDate.localeCompare(b.callDate) || a.createdAt.localeCompare(b.createdAt))) last.set(c.vehicleId, c);
  return vehicles
    .filter((v) => (!v.assignedCreId || v.assignedCreId === ctx.employee.id))
    .flatMap((v) => {
      const next = (entriesBy.get(v.id) ?? []).filter((e) => !e.completedDate).sort((a, b) => a.serviceNo - b.serviceNo)[0];
      const status = next ? serviceStatus(next, today) : "";
      const call = last.get(v.id);
      if (!next || call?.callDate === today || (call && call.nextFollowUpDate > today)) return [];
      const promised = call?.nextFollowUpDate && call.serviceId === next.id ? call.nextFollowUpDate : "";
      if (!promised && (status === "Upcoming" || status === "Appointment Booked")) return [];
      return [{ v, next, status, promised }];
    })
    .sort((a, b) => a.next.dueEndDate.localeCompare(b.next.dueEndDate))
    .map(({ v, next, status, promised }) => ({
      id: v.id,
      title: v.customerName,
      sub: join(serviceLabel(next.serviceNo), v.registrationNo || v.frameNo, v.partDesc),
      note: `Due ${formatDate(next.dueStartDate)} to ${formatDate(next.dueEndDate)}${promised ? ` · Follow-up on ${formatDate(promised)}` : ""}`,
      status: promised ? "Follow-up" : status === "Due" ? "Due" : "Missed",
      tone: promised ? "blue" : status === "Due" ? "orange" : "red",
    }));
}

export async function taskLines(ctx: EmployeeContext, kind: TaskKind): Promise<TaskLine[]> {
  if (!kindsFor(ctx).includes(kind)) return [];
  if (kind === "calls") return dueCalls(ctx);
  if (kind === "jobs")
    return (await openJobs(ctx)).map((j) => ({ id: j.id, title: j.registrationNo || j.frameNo || j.jobCardNo, sub: join(j.jobCardNo, j.jobType, j.customerName), note: `Since ${formatDate(j.jobCardDate)}`, status: j.status, tone: taskTone(j.status) }));
  if (kind === "complaints")
    return (await openComplaints(ctx)).map((c) => ({ id: c.id, title: c.subject, sub: join(c.ticketNo, c.customerName, c.registrationNo), note: `${c.groupName} / ${c.typeName} · ${formatTimestamp(c.createdAt)}`, status: c.status, tone: taskTone(c.status) }));
  if (kind === "psf") return (await openPsf(ctx)).map((p) => ({ id: p.id, title: p.customerName || p.jobCardNo, sub: join(p.jobType, p.registrationNo || p.frameNo, p.jobCardNo), note: `Delivered ${formatDate(p.closedDate)}`, status: p.status, tone: taskTone(p.status) }));
  return (await employeeAlerts(ctx.employee)).map((a) => ({
    id: a.id,
    title: a.issue,
    sub: join(a.alertNo, a.customerName, a.registrationNo || a.frameNo),
    note: join(a.targetDate && `Target ${formatDate(a.targetDate)}`, a.escalatedFrom && `Escalated from ${a.escalatedFrom}`),
    status: a.due || "Active",
    tone: taskTone(a.due),
  }));
}

/** Open work for the home screen. Service calls have no count: it needs the branch's whole service list. */
export async function taskCounts(ctx: EmployeeContext): Promise<{ kind: TaskKind; count: number | null }[]> {
  return Promise.all(kindsFor(ctx).map(async (kind) => ({ kind, count: kind === "calls" ? null : (await taskLines(ctx, kind)).length })));
}

export interface TaskDetail {
  title: string;
  status: string;
  tone: string;
  /** customer's mobile, for the Call button */
  mobile: string;
  rows: [string, string][];
  /** longer text above the rows (complaint description, alert issue) */
  text?: string;
  history: { what: string; text: string; by: string; at: string }[];
}

export type TaskRecord =
  | { kind: "jobs"; detail: TaskDetail; job: JobCard }
  | { kind: "complaints"; detail: TaskDetail; complaint: Complaint }
  | { kind: "psf"; detail: TaskDetail; psf: PsfRecord }
  | { kind: "alerts"; detail: TaskDetail; active: boolean }
  | { kind: "calls"; detail: TaskDetail; services: { value: string; label: string }[]; customer: { name: string; mobile: string }; nextId: string };

/** One task with its details, or null when it is not this employee's. */
export async function loadTask(ctx: EmployeeContext, kind: TaskKind, id: string): Promise<TaskRecord | null> {
  if (!kindsFor(ctx).includes(kind)) return null;
  const store = getStore();
  const date = (d?: string) => (d ? formatDate(d) : "");
  if (kind === "jobs") {
    const j = await store.get("jobCards", id);
    if (!j || !ownsJob(ctx, j)) return null;
    return {
      kind,
      job: j,
      detail: {
        title: j.registrationNo || j.frameNo || j.jobCardNo,
        status: j.status,
        tone: taskTone(j.status),
        mobile: j.customerMobile,
        rows: [
          ["Job card no.", j.jobCardNo],
          ["Job card date", date(j.jobCardDate)],
          ["Job type", j.jobType],
          ["Customer", j.customerName],
          ["Mobile", j.customerMobile],
          ["Frame no.", j.frameNo],
          ["Model", j.modelDescription ?? ""],
          ["Service advisor", j.serviceAdvisor],
          ["Technician", j.technician ?? ""],
          ["Remarks", j.remarks],
        ],
        history: (j.workNotes ?? []).map((n) => ({ what: "Note", ...n })).reverse(),
      },
    };
  }
  if (kind === "complaints") {
    const c = await store.get("complaints", id);
    if (!c || c.dealerId !== ctx.dealer.id || c.central || c.assignedId !== ctx.employee.id) return null;
    const events = await complaintEvents(c);
    return {
      kind,
      complaint: c,
      detail: {
        title: c.subject,
        status: c.status,
        tone: taskTone(c.status),
        mobile: c.customerMobile,
        text: c.description,
        rows: [
          ["Complaint no.", c.ticketNo],
          ["Received", formatTimestamp(c.createdAt)],
          ["Group / type", `${c.groupName} / ${c.typeName}`],
          ["Customer", c.customerName],
          ["Mobile", c.customerMobile],
          ["Registration no.", c.registrationNo],
          ["Frame no.", c.frameNo],
          ["Model", c.model],
          ["Customer's files", c.attachments?.length ? `${c.attachments.length} (ask your branch to open them in the DMS)` : ""],
        ],
        history: events.map((e) => ({ what: e.visibility === "INTERNAL" ? `${e.type} (not shown to customer)` : e.type, text: e.text, by: e.byName, at: e.createdAt })).reverse(),
      },
    };
  }
  if (kind === "psf") {
    const p = await store.get("psf", id);
    if (!p || !ownsPsf(ctx, p)) return null;
    return {
      kind,
      psf: p,
      detail: {
        title: p.customerName || p.jobCardNo,
        status: p.status,
        tone: taskTone(p.status),
        mobile: p.customerMobile,
        rows: [
          ["PSF no.", p.psfNo],
          ["Job card no.", p.jobCardNo],
          ["Job type", p.jobType],
          ["Delivered on", date(p.closedDate)],
          ["Mobile", p.customerMobile],
          ["Registration no.", p.registrationNo],
          ["Frame no.", p.frameNo],
          ["Model", p.model],
          ["Technician", p.technician],
          ["Service advisor", p.serviceAdvisor],
        ],
        history: [],
      },
    };
  }
  if (kind === "alerts") {
    const line = (await employeeAlerts(ctx.employee)).find((a) => a.id === id);
    const a = line && (await store.get("vehicleAlerts", id));
    if (!line || !a) return null;
    const events = await store.list("vehicleAlertEvents", { dealerId: a.dealerId, alertId: a.id });
    return {
      kind,
      active: a.status === "Active",
      detail: {
        title: a.issue,
        status: line.due || a.status,
        tone: taskTone(line.due),
        mobile: a.customerMobile,
        rows: [
          ["Alert no.", a.alertNo],
          ["Target date", date(a.targetDate)],
          ["Customer", a.customerName],
          ["Mobile", a.customerMobile],
          ["Registration no.", line.registrationNo],
          ["Frame no.", a.frameNo],
          ["Model", a.model],
          ["Assigned to", a.employeeName],
        ],
        history: events
          .filter((e) => e.type === "Follow-up note" || e.type === "Created")
          .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
          .map((e) => ({ what: e.type, text: e.text, by: e.by, at: e.createdAt })),
      },
    };
  }
  const v = await store.get("serviceVehicles", id);
  if (!v || v.branchId !== ctx.employee.branchId || (v.assignedCreId && v.assignedCreId !== ctx.employee.id)) return null;
  const [entries, calls] = await Promise.all([store.list("serviceEntries", { vehicleId: id }), store.list("serviceCalls", { vehicleId: id })]);
  const open = entries.filter((e) => !e.completedDate).sort((a, b) => a.serviceNo - b.serviceNo);
  const next = open[0];
  const status = next ? serviceStatus(next, todayIST()) : "Completed";
  return {
    kind: "calls",
    services: open.map((e) => ({ value: e.id, label: serviceLabel(e.serviceNo) })),
    nextId: next?.id ?? "",
    customer: { name: v.customerName, mobile: v.mobileNumber },
    detail: {
      title: v.customerName,
      status,
      tone: taskTone(status),
      mobile: v.mobileNumber,
      rows: [
        ["Next service", next ? serviceLabel(next.serviceNo) : "All done"],
        ["Due", next ? `${date(next.dueStartDate)} to ${date(next.dueEndDate)}` : ""],
        ["Appointment", date(next?.appointmentDate)],
        ["Mobile", v.mobileNumber],
        ["Registration no.", v.registrationNo ?? ""],
        ["Frame no.", v.frameNo],
        ["Model", v.partDesc],
        ["Sale date", date(v.saleDate)],
      ],
      history: calls
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((c) => ({ what: join(c.callStatus, c.customerResponse, c.appointmentDate && `appointment ${date(c.appointmentDate)}`, c.nextFollowUpDate && `next call ${date(c.nextFollowUpDate)}`), text: c.callRemarks, by: c.assignedCre || c.calledBy, at: c.createdAt })),
    },
  };
}
