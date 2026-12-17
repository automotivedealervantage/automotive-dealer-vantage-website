"use server";

import { ATTACHMENT_FORMATS, MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { CENTRAL, MAX_COMPLAINT_FILES, MAX_DESCRIPTION, MAX_MESSAGE, MAX_SUBJECT, openGroups, SATISFACTION, startClock, type PortalOptions, type PortalTicket, type PortalVehicle } from "@/lib/complaints";
import { todayIST } from "@/lib/dates";
import type { Attachment, Complaint, WorkClock } from "@/lib/types";
import { cloudinaryReady, uploadTicket, verifyUpload, type UploadTicket } from "@/server/cloudinary";
import { RuleError } from "@/server/common";
import { addComplaintEvent, complaintEntity, complaintMasters, workClock } from "@/server/modules/complaints";
import { allBranchIds } from "@/server/modules/vehicleChecks";
import { getStore, type DataStore } from "@/server/store";
import { branchRecordId, newKey } from "@/server/store/paths";
import { matchTicket, matchVehicle, portalOptions, provenTicketId, provenVehicle, publicTicket, publicVehicle, uploadFolder } from "./complaints";

/** Actions of the public complaint page. There is no login: each one checks the signed proof of the step before it. */

type Failed = { error: string; fieldErrors?: Record<string, string> };

async function safely<T extends object>(fn: () => Promise<T | Failed>): Promise<T | Failed> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    console.error("Complaint portal", e);
    return { error: "Something went wrong. Please try again in a few minutes." };
  }
}

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const REQUEST_ID = /^[A-Za-z0-9-]{20,60}$/;

async function auditCustomer(tx: DataStore, c: Complaint, action: string, summary: string) {
  await tx.create("auditLogs", { actor: "Customer", role: "CUSTOMER", dealerId: c.dealerId, branchId: c.branchId, action, entity: complaintEntity(c), entityId: c.id, summary: summary.slice(0, 500) });
}

/** Page refresh on the new-complaint form: the same vehicle again. Null when the proof has run out or the vehicle details changed. */
export async function resumeVehicleAction(token: string): Promise<{ found: { vehicle: PortalVehicle; options: PortalOptions; uploads: boolean } | null } | Failed> {
  return safely(async () => {
    const v = await provenVehicle(token).catch((e) => {
      if (e instanceof RuleError) return null;
      throw e;
    });
    return { found: v && { vehicle: publicVehicle(v), options: await portalOptions(), uploads: cloudinaryReady() } };
  });
}

export async function verifyVehicleAction(input: { mobile: string; registrationNo: string; frameNo: string }): Promise<{ token: string; vehicle: PortalVehicle; options: PortalOptions; uploads: boolean } | Failed> {
  return safely(async () => {
    const r = await matchVehicle(str(input?.mobile), str(input?.registrationNo), str(input?.frameNo));
    return { ...r, options: await portalOptions(), uploads: cloudinaryReady() };
  });
}

/** Permission to upload ONE file into the folder of this form. */
export async function complaintUploadAction(token: string, requestId: string): Promise<{ ticket: UploadTicket } | Failed> {
  return safely(async () => {
    const v = await provenVehicle(token);
    if (!REQUEST_ID.test(str(requestId)) || !cloudinaryReady()) throw new RuleError("Files cannot be uploaded right now. You can send the complaint without them.");
    return { ticket: uploadTicket(uploadFolder(v, requestId)) };
  });
}

export interface UploadedFile {
  name: string;
  result: { public_id?: unknown; version?: unknown; signature?: unknown; resource_type?: unknown; format?: unknown; bytes?: unknown };
}

/** Only files that Cloudinary confirms were uploaded into this form's own folder. */
function checkedFiles(files: UploadedFile[], folder: string, uploadedBy: string): Attachment[] {
  const list = Array.isArray(files) ? files : [];
  if (list.length > MAX_COMPLAINT_FILES) throw new RuleError(`At most ${MAX_COMPLAINT_FILES} files can be attached.`);
  return list.map((f) => {
    const r = f?.result ?? {};
    const publicId = str(r.public_id, 300);
    const version = Number(r.version);
    const format = str(r.format || String(f?.name ?? "").split(".").pop(), 10).toLowerCase();
    const bytes = Number(r.bytes) || 0;
    if (!publicId.startsWith(`${folder}/`) || !Number.isInteger(version) || !verifyUpload(publicId, version, str(r.signature))) throw new RuleError("A file could not be verified. Remove it and attach it again.");
    if (!ATTACHMENT_FORMATS.includes(format) || bytes > MAX_ATTACHMENT_BYTES) throw new RuleError("Only photos (JPG, PNG, WEBP, HEIC) and PDF files up to 10 MB can be attached.");
    return {
      id: newKey(),
      publicId,
      resourceType: r.resource_type === "raw" || r.resource_type === "video" ? r.resource_type : "image",
      format,
      version,
      bytes,
      name: (str(f.name, 120) || "file").replace(/[\\/]/g, "_"),
      uploadedBy,
      uploadedAt: new Date().toISOString(),
    };
  });
}

export interface ComplaintInput {
  requestId: string;
  dealerId: string;
  branchId: string;
  groupId: string;
  typeId: string;
  subject: string;
  description: string;
  files: UploadedFile[];
}

export async function createComplaintAction(token: string, input: ComplaintInput): Promise<{ ticketNo: string } | Failed> {
  return safely(async () => {
    const v = await provenVehicle(token);
    const store = getStore();
    const dealerId = str(input?.dealerId);
    const branchId = str(input?.branchId);
    const subject = str(input?.subject, MAX_SUBJECT + 1);
    const description = str(input?.description, MAX_DESCRIPTION + 1);
    const requestId = str(input?.requestId);
    if (!REQUEST_ID.test(requestId)) throw new RuleError("Please reload the page and try again.");

    const [dealer, branch, masters] = await Promise.all([store.get("dealers", dealerId), store.get("branches", branchId), complaintMasters()]);
    const group = openGroups(masters).find((g) => g.id === input.groupId);
    const type = group?.types.find((t) => t.id === input.typeId);
    const fieldErrors: Record<string, string> = {};
    if (!dealer?.active) fieldErrors.dealerId = "Select the dealer.";
    if (!branch?.active || branch.dealerId !== dealerId) fieldErrors.branchId = "Select a branch of this dealer.";
    if (!group) fieldErrors.groupId = "Select the complaint group.";
    if (!type) fieldErrors.typeId = "Select the complaint type.";
    if (!subject) fieldErrors.subject = "Enter the subject.";
    else if (subject.length > MAX_SUBJECT) fieldErrors.subject = `At most ${MAX_SUBJECT} characters.`;
    if (!description) fieldErrors.description = "Describe the problem.";
    else if (description.length > MAX_DESCRIPTION) fieldErrors.description = `At most ${MAX_DESCRIPTION} characters.`;
    if (Object.keys(fieldErrors).length || !dealer || !branch || !group || !type) return { error: "Please check the highlighted fields.", fieldErrors };
    const attachments = checkedFiles(input.files, uploadFolder(v, requestId), v.customerName);

    const id = branchRecordId(branchId, "complaint", requestId);
    // same vehicle, group and type anywhere in the DMS: the earlier complaints are linked, nothing is blocked
    const repeatOf = (await Promise.all((await allBranchIds()).map((b) => store.list("complaints", { branchId: b, frameNo: v.frameNo }))))
      .flat()
      .filter((c) => c.groupId === group.id && c.typeId === type.id && c.id !== id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((c) => ({ id: c.id, ticketNo: c.ticketNo, createdAt: c.createdAt }));

    const year = todayIST().slice(0, 4);
    const seriesId = `complaintSeries_${year}`;
    const ticketNo = await store.transaction(async (tx) => {
      const same = await tx.get("complaints", id);
      if (same) return same.ticketNo; // the same form sent twice
      const series = await tx.get("settings", seriesId);
      const serial = (series?.lastComplaintSerial ?? 0) + 1;
      const no = `CMP-${year}-${String(serial).padStart(6, "0")}`;
      if (series) await tx.update("settings", seriesId, { lastComplaintSerial: serial });
      else await tx.create("settings", { id: seriesId, lastComplaintSerial: serial });
      const c = await tx.create("complaints", {
        id,
        dealerId,
        branchId,
        ticketNo: no,
        customerId: v.customerId,
        customerName: v.customerName,
        customerMobile: v.mobile,
        vehicleSource: v.source,
        vehicleId: v.id,
        registrationNo: v.registrationNo,
        frameNo: v.frameNo,
        model: v.model,
        dealerName: dealer.name,
        branchName: branch.name,
        groupId: group.id,
        groupName: group.name,
        typeId: type.id,
        typeName: type.name,
        department: type.department,
        central: type.department === CENTRAL,
        subject,
        description,
        attachments,
        status: "Open",
        assignedId: "",
        assignedName: "",
        resolvedById: "",
        resolvedByName: "",
        resolvedByUser: "",
        resolvedAt: "",
        resolutionRemarks: "",
        reopenCount: 0,
        repeatOf,
        rating: 0,
        satisfaction: "",
        feedback: "",
        closedAt: "",
      });
      await tx.create("complaintNumbers", { id: no, complaintId: id });
      await addComplaintEvent(tx, c, null, { type: "Open", visibility: "PUBLIC", text: "", after: "Open" });
      if (repeatOf.length) await addComplaintEvent(tx, c, null, { type: "Repeat linked", visibility: "INTERNAL", text: repeatOf.map((r) => r.ticketNo).join(", ") });
      await auditCustomer(tx, c, "create", `${no} (${group.name} / ${type.name}): ${subject}`);
      return no;
    });
    return { ticketNo };
  });
}

export async function trackComplaintAction(input: { ticketNo: string; vehicleNo: string }): Promise<{ token: string; ticket: PortalTicket } | Failed> {
  return safely(() => matchTicket(str(input?.ticketNo), str(input?.vehicleNo)));
}

/** Page refresh: opens the same complaint again with its latest status. Null when the proof has run out. */
export async function resumeTicketAction(token: string): Promise<{ ticket: PortalTicket | null } | Failed> {
  return safely(async () => {
    const id = await provenTicketId(token).catch(() => "");
    const c = id ? await getStore().get("complaints", id) : null;
    return { ticket: c ? await publicTicket(c) : null };
  });
}

/** The customer's answer to a Resolved complaint, saved only once. */
async function answer(token: string, change: (c: Complaint, work: WorkClock) => { patch: Partial<Complaint>; event: Parameters<typeof addComplaintEvent>[3]; summary: string }): Promise<{ ticket: PortalTicket }> {
  const id = await provenTicketId(token);
  const store = getStore();
  await store.transaction(async (tx) => {
    const c = await tx.get("complaints", id);
    if (!c) throw new RuleError("Complaint not found.");
    if (c.status !== "Resolved") throw new RuleError(c.status === "Closed" ? "This complaint is already closed." : "We are still working on this complaint. You can close it once it is Resolved.");
    const { patch, event, summary } = change(c, (await workClock(c, tx)) ?? { since: "", ms: 0 });
    await tx.update("complaints", id, patch);
    await addComplaintEvent(tx, c, null, event);
    await auditCustomer(tx, c, "status", summary);
  });
  const saved = await store.get("complaints", id);
  if (!saved) throw new RuleError("Complaint not found.");
  return { ticket: await publicTicket(saved) };
}

export async function closeComplaintAction(token: string, ratingInput: number, feedbackInput: string): Promise<{ ticket: PortalTicket } | Failed> {
  return safely(async () => {
    const rating = Number(ratingInput);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Select a rating from 1 to 5 stars." };
    const feedback = str(feedbackInput, MAX_MESSAGE);
    return answer(token, (c) => ({
      patch: { status: "Closed", rating, satisfaction: SATISFACTION[rating], feedback, closedAt: new Date().toISOString() },
      event: { type: "Closed", visibility: "PUBLIC", text: feedback, before: c.status, after: "Closed", rating, employeeId: c.resolvedById },
      summary: `${c.ticketNo}: closed by the customer, ${rating}/5 for ${c.resolvedByName}`,
    }));
  });
}

/** Not resolved: back to In Process. The earlier resolution stays in the history. */
export async function reopenComplaintAction(token: string, reasonInput: string): Promise<{ ticket: PortalTicket } | Failed> {
  return safely(async () => {
    const reason = str(reasonInput, MAX_MESSAGE);
    return answer(token, (c, work) => ({
      patch: { status: "In Process", work: startClock(work, new Date().toISOString()), reopenCount: c.reopenCount + 1, resolvedById: "", resolvedByName: "", resolvedByUser: "", resolvedAt: "", resolutionRemarks: "" },
      event: { type: "Reopened", visibility: "PUBLIC", text: reason, before: c.status, after: "In Process" },
      summary: `${c.ticketNo}: reopened by the customer${reason ? `: ${reason}` : ""}`,
    }));
  });
}
