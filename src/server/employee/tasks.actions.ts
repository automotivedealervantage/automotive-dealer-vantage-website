"use server";

import type { ActionState } from "@/lib/action-state";
import { todayIST } from "@/lib/dates";
import type { JobCard } from "@/lib/types";
import { jobCardStatus } from "@/lib/wpr";
import { alertGate } from "@/server/alertGate";
import { audit } from "@/server/audit";
import { fail, guarded, parseForm, RuleError } from "@/server/common";
import { addMessage, resolveComplaint, startComplaint, text } from "@/server/modules/complaintWork";
import { progress, saveJobCard } from "@/server/modules/jobCardWork";
import { savePsf } from "@/server/modules/psfWork";
import { logCall } from "@/server/modules/serviceCallWork";
import { addAlertEvent } from "@/server/modules/vehicleAlerts";
import { getStore, type DataStore } from "@/server/store";
import { closeJobFields } from "./taskForms";
import { getEmployee, type EmployeeContext } from "./session";
import { actorOf, loadTask, ownsJob } from "./tasks";

/** What an employee may do with a task. Vehicle, customer and other details are never taken from the form. */

const NOTE_MAX = 1000;

async function employee(): Promise<EmployeeContext> {
  const ctx = await getEmployee();
  if (!ctx) throw new RuleError("Your login has ended. Log in again.");
  if (ctx.login.mustChangePassword) throw new RuleError("Change your temporary password first.");
  return ctx;
}

/** The job card inside the transaction: still this employee's and not finished meanwhile. */
async function openJob(ctx: EmployeeContext, id: string, tx: DataStore = getStore()): Promise<JobCard> {
  const j = id ? await tx.get("jobCards", id) : null;
  if (!j || !ownsJob(ctx, j)) throw new RuleError("This job card is not assigned to you.");
  if (j.status === "Closed" || j.status === "Cancelled") throw new RuleError(`This job card is already ${j.status}.`);
  return j;
}

async function moveJob(id: string, formData: FormData, workStatus: "Job Complete" | "Closed"): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const user = actorOf(ctx);
    const before = await openJob(ctx, id);
    if (workStatus === "Job Complete" && before.jobCompletedDate) throw new RuleError("The job is already marked complete.");
    let typed: Record<string, string> = {};
    if (workStatus === "Closed") {
      const parsed = parseForm([{ fields: closeJobFields(before) }], formData);
      if ("state" in parsed) return parsed.state;
      typed = parsed.values;
    }
    const workOf = (j: JobCard) => {
      // an invoice already entered in the DMS stays as it is
      const saved = { invoiceNo: j.invoiceNo ?? "", invoiceDate: j.invoiceDate ?? "", invoiceValue: j.invoiceValue != null ? String(j.invoiceValue) : "" };
      const pick = (k: keyof typeof saved) => saved[k] || typed[k] || "";
      const work = progress({ workStatus, invoiceNo: pick("invoiceNo"), invoiceDate: pick("invoiceDate"), invoiceValue: pick("invoiceValue") }, j.jobCardDate, j.technician ?? "", j);
      if (work.errors.technicianId) throw new RuleError("No technician is assigned to this job card. Ask your branch to assign one first.");
      return work;
    };
    const first = workOf(before);
    if (Object.keys(first.errors).length) return fail(first.errors);
    const gate = await alertGate(user, formData, { dealerId: before.dealerId, refs: [before], module: "Job Card", action: "Edit" });
    if (gate.block) return { alertGate: gate.block };
    return gate.commit(
      () =>
        getStore().transaction(async (tx): Promise<ActionState> => {
          const j = await openJob(ctx, id, tx);
          const work = workOf(j);
          if (Object.keys(work.errors).length) return fail(work.errors);
          await saveJobCard(tx, user, j, { ...work.progress, status: jobCardStatus({ technician: j.technician, technicianId: j.technicianId, ...work.progress }) });
          return { ok: true, message: workStatus === "Closed" ? "Job card closed. The vehicle is delivered." : "Marked Job Complete." };
        }),
      (r) => (r.ok ? { id, href: `/job-cards/${id}` } : null),
    );
  });
}

export async function completeJobAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return moveJob(id, formData, "Job Complete");
}

export async function closeJobAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return moveJob(id, formData, "Closed");
}

export async function jobNoteAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const note = text(formData, "note").slice(0, NOTE_MAX);
    if (!note) return fail({ note: "Write the note." });
    await getStore().transaction(async (tx) => {
      const j = await openJob(ctx, id, tx);
      const by = `${ctx.employee.name} (${ctx.employee.employeeCode})`;
      await tx.update("jobCards", id, { workNotes: [...(j.workNotes ?? []), { at: new Date().toISOString(), by, text: note }].slice(-100) });
      await audit(actorOf(ctx), "update", "job card", id, `${j.jobCardNo}: work note added`, { dealerId: j.dealerId, branchId: j.branchId }, tx);
    });
    return { ok: true, message: "Note saved. Your branch sees it on the job card." };
  });
}

/** Runs a complaint action as this employee, in the complaint's own branch. */
async function onComplaint(id: string, run: (user: ReturnType<typeof actorOf>, ctx: EmployeeContext) => Promise<ActionState>): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const task = await loadTask(ctx, "complaints", id);
    if (task?.kind !== "complaints") throw new RuleError("This complaint is not assigned to you.");
    return run(actorOf(ctx, task.complaint.branchId), ctx);
  });
}

export async function startComplaintTaskAction(id: string): Promise<ActionState> {
  return onComplaint(id, (user, ctx) => startComplaint(user, id, ctx.employee));
}

export async function replyComplaintTaskAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return onComplaint(id, (user, ctx) => addMessage(user, id, formData, "PUBLIC", ctx.employee));
}

export async function remarkComplaintTaskAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return onComplaint(id, (user, ctx) => addMessage(user, id, formData, "INTERNAL", ctx.employee));
}

export async function resolveComplaintTaskAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return onComplaint(id, (user, ctx) => resolveComplaint(user, id, formData, ctx.employee));
}

export async function alertNoteTaskAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const note = text(formData, "note").slice(0, NOTE_MAX);
    if (!note) return fail({ note: "Write what was done." });
    if (!(await loadTask(ctx, "alerts", id))) throw new RuleError("This alert is not assigned to you, or it is already resolved.");
    await getStore().transaction(async (tx) => {
      const a = await tx.get("vehicleAlerts", id);
      if (a?.status !== "Active") throw new RuleError("This alert is already resolved.");
      await addAlertEvent(tx, a, actorOf(ctx, a.branchId), { type: "Follow-up note", text: note });
    });
    return { ok: true, message: "Note saved. Your branch sees it on the alert." };
  });
}

/** CRE: follow-up call of a customer. The CRE is always the logged-in employee. */
export async function callTaskAction(vehicleId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const task = await loadTask(ctx, "calls", vehicleId);
    if (task?.kind !== "calls") throw new RuleError("This customer is with another CRE.");
    formData.set("creId", ctx.employee.id);
    formData.set("callDate", todayIST());
    formData.set("contactPerson", task.customer.name);
    formData.set("contactMobile", task.customer.mobile);
    formData.delete("callTime");
    return logCall(actorOf(ctx), vehicleId, formData);
  });
}

/** CRE: feedback of a post service call. The PSF becomes this CRE's. */
export async function psfTaskAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const ctx = await employee();
    const task = await loadTask(ctx, "psf", id);
    if (task?.kind !== "psf") throw new RuleError("This PSF is with another CRE.");
    if (task.psf.status === "Closed") throw new RuleError("This PSF is already closed.");
    formData.set("creId", ctx.employee.id);
    formData.set("dealerVoice", task.psf.dealerVoice);
    return savePsf(actorOf(ctx), id, formData);
  });
}
