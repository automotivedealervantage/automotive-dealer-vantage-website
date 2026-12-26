import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { COMPLAINT_GUARD, openGroups, type PortalOptions, type PortalTicket, type PortalVehicle } from "@/lib/complaints";
import { digits, normalizeFrame, normalizeRegNo } from "@/lib/format";
import { featureOn } from "@/lib/permissions";
import type { Complaint } from "@/lib/types";
import { RuleError } from "@/server/common";
import { complaintEvents, complaintMasters } from "@/server/modules/complaints";
import { customerIdOf } from "@/server/modules/vehicleAlerts";
import { allBranchIds } from "@/server/modules/vehicleChecks";
import { getStore } from "@/server/store";

/**
 * Public complaint portal (no login). Everything it returns goes to a customer:
 * only the fields listed in PortalVehicle / PortalTicket ever leave this file.
 */

// ---------------------------------------------------------------------------
// Short-lived proof that the customer passed a check (never a DMS session)
// ---------------------------------------------------------------------------

const AUDIENCE = "adv-complaint-portal";
type Proof = { kind: "vehicle"; source: Complaint["vehicleSource"]; id: string; key: string } | { kind: "ticket"; id: string };

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET is not set.");
  return new TextEncoder().encode(s);
}

/** An opened complaint can be refreshed for 12 hours; the vehicle check for a new complaint lasts one hour. */
export async function signProof(proof: Proof): Promise<string> {
  return new SignJWT({ proof }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(proof.kind === "ticket" ? "12h" : "60m").setIssuer(AUDIENCE).setAudience(AUDIENCE).sign(secret());
}

async function readProof<K extends Proof["kind"]>(token: unknown, kind: K): Promise<Extract<Proof, { kind: K }>> {
  if (typeof token === "string" && token) {
    try {
      const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"], issuer: AUDIENCE, audience: AUDIENCE });
      const proof = payload.proof as Proof | undefined;
      if (proof?.kind === kind) return proof as Extract<Proof, { kind: K }>;
    } catch {
      // expired or changed: same message below
    }
  }
  throw new RuleError("For your safety this page has timed out. Please enter your details again.");
}

// ---------------------------------------------------------------------------
// Protection against guessing
// ---------------------------------------------------------------------------

const hash = (v: string) => createHash("sha256").update(v).digest("hex").slice(0, 32);
const MINUTES = COMPLAINT_GUARD.minutes;

/** Wrong tries are counted per frame / complaint number, and more loosely per network (many customers share one mobile network address). */
async function guardsFor(subject: string): Promise<{ id: string; max: number }[]> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  return [
    { id: `CMP:S:${hash(subject)}`, max: COMPLAINT_GUARD.perSubject },
    { id: `CMP:N:${hash(ip)}`, max: COMPLAINT_GUARD.perNetwork },
  ];
}

/** Runs a lookup; a miss is counted, and too many misses block further tries for a while. */
async function withThrottle<T>(subject: string, lookup: () => Promise<T | null>, mismatch: string): Promise<T> {
  const store = getStore();
  const guards = await guardsFor(subject);
  const saved = await Promise.all(guards.map((g) => store.get("loginGuards", g.id)));
  if (saved.some((s) => s?.lockedUntil && Date.parse(s.lockedUntil) > Date.now())) throw new RuleError(`Too many wrong attempts. Please try again after ${MINUTES} minutes.`);
  const found = await lookup();
  if (found) return found;
  await store.transaction(async (tx) => {
    const rows = await Promise.all(guards.map((g) => tx.get("loginGuards", g.id)));
    for (const [i, g] of guards.entries()) {
      const row = rows[i];
      const recent = row && Date.parse(row.updatedAt) > Date.now() - MINUTES * 60_000;
      const attempts = (recent ? row.failedAttempts : 0) + 1;
      const patch = attempts >= g.max ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + MINUTES * 60_000).toISOString() } : { failedAttempts: attempts, lockedUntil: null };
      if (row) await tx.update("loginGuards", g.id, patch);
      else await tx.create("loginGuards", { id: g.id, ...patch });
    }
  });
  throw new RuleError(mismatch);
}

// ---------------------------------------------------------------------------
// Create Complaint: the customer's vehicle
// ---------------------------------------------------------------------------

export interface MatchedVehicle extends PortalVehicle {
  source: Complaint["vehicleSource"];
  id: string;
  customerId: string;
}

const mobileKey = (v: string | undefined) => digits(v).slice(-10);

/** One shape for the three DMS records that hold a customer's vehicle. */
async function vehicleRecords(frameNo: string): Promise<MatchedVehicle[]> {
  const store = getStore();
  const perBranch = await Promise.all(
    (await allBranchIds()).map(async (branchId) => {
      const [master, tracker, cards] = await Promise.all([
        store.list("vehicles", { branchId, chassisNo: frameNo }),
        store.list("serviceVehicles", { branchId, frameNo }),
        store.list("jobCards", { branchId, frameNo }),
      ]);
      const shape = (source: MatchedVehicle["source"], id: string, dealerId: string, customerName: string, mobile: string, registrationNo: string | undefined, model: string | undefined): MatchedVehicle => ({
        source,
        id,
        customerName,
        mobile: mobileKey(mobile),
        registrationNo: normalizeRegNo(registrationNo),
        frameNo,
        model: model ?? "",
        customerId: customerIdOf(dealerId, mobile, frameNo),
      });
      return {
        master: master.map((v) => shape("vehicles", v.id, v.dealerId, v.customerName, v.mobileNo, v.registrationNo, v.modelDescription)),
        tracker: tracker.map((v) => shape("serviceVehicles", v.id, v.dealerId, v.customerName, v.mobileNumber, v.registrationNo, v.partDesc)),
        cards: cards.map((v) => shape("jobCards", v.id, v.dealerId, v.customerName, v.customerMobile, v.registrationNo, v.modelDescription)),
      };
    }),
  );
  // Vehicle Master first, then the Service Tracker, then job cards
  return [...perBranch.flatMap((b) => b.master), ...perBranch.flatMap((b) => b.tracker), ...perBranch.flatMap((b) => b.cards)];
}

const vehicleKey = (v: MatchedVehicle) => hash(`${v.mobile}|${v.registrationNo}|${v.frameNo}`);

/** Mobile, registration and frame must all be on the SAME record. */
export async function matchVehicle(mobileInput: string, regInput: string, frameInput: string): Promise<{ token: string; vehicle: PortalVehicle }> {
  const mobile = mobileKey(mobileInput);
  const registrationNo = normalizeRegNo(regInput).slice(0, 20);
  const frameNo = normalizeFrame(frameInput).slice(0, 30);
  if (mobile.length !== 10 || !registrationNo || !frameNo) throw new RuleError("Enter the 10-digit mobile number, registration number and frame number.");
  const v = await withThrottle(
    `frame:${frameNo}`,
    async () => (await vehicleRecords(frameNo)).find((r) => r.customerName && r.mobile === mobile && r.registrationNo === registrationNo) ?? null,
    "These details do not match our records. Please check all three and try again, or contact your dealer.",
  );
  return { token: await signProof({ kind: "vehicle", source: v.source, id: v.id, key: vehicleKey(v) }), vehicle: publicVehicle(v) };
}

export function publicVehicle(v: MatchedVehicle): PortalVehicle {
  return { customerName: v.customerName, mobile: v.mobile, registrationNo: v.registrationNo, frameNo: v.frameNo, model: v.model };
}

/** The verified vehicle, read again from the DMS (nothing about it comes from the browser). */
export async function provenVehicle(token: unknown): Promise<MatchedVehicle> {
  const p = await readProof(token, "vehicle");
  const row = await getStore().get(p.source, p.id);
  const frameNo = row ? normalizeFrame("chassisNo" in row ? row.chassisNo : row.frameNo) : "";
  const v = frameNo ? (await vehicleRecords(frameNo)).find((r) => r.source === p.source && r.id === p.id) : null;
  if (!v || vehicleKey(v) !== p.key) throw new RuleError("The vehicle details have changed. Please enter your details again.");
  return v;
}

/** Choices of the form: active dealers that use Customer Complaints, with their active branches, active groups with their active types. */
export async function portalOptions(): Promise<PortalOptions> {
  const store = getStore();
  const [dealers, branches, groups] = await Promise.all([store.list("dealers"), store.list("branches"), complaintMasters()]);
  return {
    dealers: dealers
      .filter((d) => d.active && featureOn(d.modulesOff, "complaints"))
      .map((d) => ({
        id: d.id,
        name: d.city ? `${d.name}, ${d.city}` : d.name,
        branches: branches
          .filter((b) => b.dealerId === d.id && b.active && featureOn(b.modulesOff, "complaints"))
          .map((b) => ({ id: b.id, name: b.name }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter((d) => d.branches.length)
      .sort((a, b) => a.name.localeCompare(b.name)),
    groups: openGroups(groups).map((g) => ({ id: g.id, name: g.name, types: g.types.map((t) => ({ id: t.id, name: t.name, department: t.department })) })),
  };
}

/** Storage folder of the files chosen in one form (the complaint does not exist yet). */
export const uploadFolder = (v: MatchedVehicle, requestId: string) => `adv/customer-complaints/${hash(`${v.id}|${requestId}`)}`;

// ---------------------------------------------------------------------------
// Track Complaint
// ---------------------------------------------------------------------------

export async function matchTicket(ticketInput: string, vehicleInput: string): Promise<{ token: string; ticket: PortalTicket }> {
  const ticketNo = ticketInput.replace(/\s+/g, "").toUpperCase().slice(0, 20);
  const registrationNo = normalizeRegNo(vehicleInput);
  const frameNo = normalizeFrame(vehicleInput);
  if (!ticketNo || !registrationNo || !frameNo) throw new RuleError("Enter the complaint number and the registration or frame number.");
  const c = await withThrottle(
    `ticket:${ticketNo}`,
    async () => {
      if (!/^CMP-\d{4}-\d{6,}$/.test(ticketNo)) return null;
      const ref = await getStore().get("complaintNumbers", ticketNo);
      const found = ref ? await getStore().get("complaints", ref.complaintId) : null;
      return found && (found.registrationNo === registrationNo || found.frameNo === frameNo) ? found : null;
    },
    "No complaint matches these details. Please check both and try again.",
  );
  return { token: await signProof({ kind: "ticket", id: c.id }), ticket: await publicTicket(c) };
}

export async function provenTicketId(token: unknown): Promise<string> {
  return (await readProof(token, "ticket")).id;
}

/** What the customer may see. Built field by field: internal remarks, assignments and staff logins are never included. */
export async function publicTicket(c: Complaint): Promise<PortalTicket> {
  const events = (await complaintEvents(c)).filter((e) => e.visibility === "PUBLIC");
  const done = c.status === "Resolved" || c.status === "Closed";
  return {
    ticketNo: c.ticketNo,
    status: c.status,
    createdAt: c.createdAt,
    customerName: c.customerName,
    registrationNo: c.registrationNo,
    frameNo: c.frameNo,
    model: c.model,
    dealerName: c.dealerName,
    branchName: c.branchName,
    groupName: c.groupName,
    typeName: c.typeName,
    subject: c.subject,
    description: c.description,
    files: c.attachments.map((a) => a.name),
    resolvedByName: done ? c.resolvedByName : "",
    resolution: done ? c.resolutionRemarks : "",
    rating: c.rating,
    satisfaction: c.satisfaction,
    feedback: c.feedback,
    events: events.map((e) => ({ type: e.type, text: e.text, at: e.createdAt })),
  };
}
