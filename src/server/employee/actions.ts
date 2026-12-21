"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { checkGps, formatDistance, gpsNeedsReview, istTime, locationText, minutesBetween, type GpsReading } from "@/lib/attendance";
import { todayIST } from "@/lib/dates";
import { normalizeCode } from "@/lib/format";
import type { EmployeeAttendance } from "@/lib/types";
import { hashPassword, passwordProblem, verifyPassword } from "@/server/auth/password";
import { attendanceRecordId, branchAttendance, checkQr, writeAttendanceAudit } from "@/server/modules/attendance";
import { readJpeg, removeFile, savePhoto } from "@/server/storage";
import { getStore } from "@/server/store";
import { isQuotaError, QUOTA_MESSAGE } from "@/server/store/quota";
import { validRootId } from "@/server/store/paths";
import { findAccount } from "@/server/auth/accounts";
import { loginBranch } from "@/server/auth/manager";
import { createEmployeeSession, deleteEmployeeSession, getEmployee } from "./session";

const SELFIE_MAX_BYTES = 400 * 1024;
const SELFIE_NOTE = "Selfie to verify";
const MAX_ATTEMPTS = 4;
const LOCK_MINUTES = 15;
const GENERIC = "Invalid Employee Code / Employee ID, branch or password.";

const loginSchema = z.object({
  loginType: z.enum(["DEALER", "BRANCH"], { message: "Select Dealer or Branch." }),
  /** the dealer ID (or branch ID) entered on the login page */
  username: z.string().trim().min(1, "Enter the Dealer ID.").max(40),
  branchId: z.string().trim().max(80).optional(),
  employeeId: z.string().trim().min(1, "Enter your Employee Code / Employee ID.").max(40),
  password: z.string().min(1, "Enter your password.").max(128),
});

/**
 * EMPLOYEE MANAGEMENT (employee self-service) sign-in from the main login page:
 * Dealer ID (or Branch ID) + branch + Employee Code + the employee's own password.
 * The employee must belong to that dealer and branch. Same answer for every
 * kind of mismatch; 4 failures lock the Employee ID for 15 minutes.
 */
export async function employeeLoginAction(prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    return await employeeLogin(prev, formData);
  } catch (e) {
    unstable_rethrow(e);
    if (!isQuotaError(e)) throw e;
    console.error(e);
    return { error: QUOTA_MESSAGE };
  }
}

async function employeeLogin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    loginType: formData.get("loginType"),
    username: formData.get("username"),
    branchId: formData.get("branchId") || undefined,
    employeeId: formData.get("employeeId"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the login details." };
  if (parsed.data.loginType === "DEALER" && !parsed.data.branchId) return { error: "Select the branch." };
  const code = normalizeCode(parsed.data.employeeId);
  const store = getStore();
  const guardId = `EMPLOYEE:${code}`;
  if (!code || !validRootId(guardId)) {
    await verifyPassword(parsed.data.password, null);
    return { error: GENERIC };
  }
  const guard = await store.get("loginGuards", guardId);
  if (guard?.lockedUntil && Date.parse(guard.lockedUntil) > Date.now()) return { error: `Too many incorrect attempts. Try again after ${LOCK_MINUTES} minutes or ask your manager to reset your password.` };

  const account = await findAccount(parsed.data.loginType, parsed.data.username).catch(() => null);
  const contextBranch = account ? await loginBranch(account, parsed.data.branchId ?? "") : null;
  const login = validRootId(code) ? await store.get("employeeLogins", code) : null;
  const employee = login ? await store.get("employees", login.employeeId) : null;
  const [dealer, branch] = employee ? await Promise.all([store.get("dealers", employee.dealerId), store.get("branches", employee.branchId)]) : [null, null];
  // the employee must be of the dealer and branch chosen on the login page
  const inContext = !!(account && account.kind !== "SUPER_ADMIN" && contextBranch && employee && employee.dealerId === account.dealer.id && employee.branchId === contextBranch.id);
  const usable = !!(inContext && login?.passwordHash && employee?.active && employee.employeeCode === login.id && dealer?.active && branch?.active);
  const valid = await verifyPassword(parsed.data.password, usable ? login!.passwordHash : null);
  if (!usable || !valid) {
    const attempts = (guard?.failedAttempts ?? 0) + 1;
    const patch = attempts >= MAX_ATTEMPTS ? { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() } : { failedAttempts: attempts, lockedUntil: null };
    if (guard) await store.update("loginGuards", guardId, patch);
    else await store.create("loginGuards", { id: guardId, ...patch });
    return { error: attempts >= MAX_ATTEMPTS ? `Too many incorrect attempts. Locked for ${LOCK_MINUTES} minutes.` : GENERIC };
  }
  if (guard) await store.update("loginGuards", guardId, { failedAttempts: 0, lockedUntil: null });
  await store.update("employeeLogins", login!.id, { lastLoginAt: new Date().toISOString() });
  await createEmployeeSession({ code: login!.id, employeeId: login!.employeeId, v: login!.sessionVersion ?? 0 });
  redirect(login!.mustChangePassword ? "/staff/change-password" : "/staff");
}

export async function employeeLogoutAction(): Promise<void> {
  await deleteEmployeeSession();
  redirect("/login?loggedOut=1&role=EMPLOYEE");
}

/** Own password change; ends the employee's sessions on other devices. */
export async function changeEmployeePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ctx = await getEmployee();
  if (!ctx) return { error: "Your session has expired. Please log in again." };
  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  if (!(await verifyPassword(current, ctx.login.passwordHash))) return { error: "Current password is not correct.", fieldErrors: { currentPassword: "Not correct." } };
  const problem = passwordProblem(next);
  if (problem) return { error: problem, fieldErrors: { newPassword: problem } };
  if (next !== confirm) return { error: "Passwords do not match.", fieldErrors: { confirmPassword: "Passwords do not match." } };
  if (next === current) return { error: "Choose a password different from the current one.", fieldErrors: { newPassword: "Same as the current password." } };
  const v = (ctx.login.sessionVersion ?? 0) + 1;
  await getStore().update("employeeLogins", ctx.login.id, {
    passwordHash: await hashPassword(next),
    mustChangePassword: false,
    sessionVersion: v,
    passwordSetAt: new Date().toISOString(),
    passwordSetBy: `${ctx.login.id} (self)`,
  });
  await createEmployeeSession({ code: ctx.login.id, employeeId: ctx.employee.id, v });
  redirect("/staff?changed=1");
}

// ---------------------------------------------------------------------------
// Punch In / Punch Out
// ---------------------------------------------------------------------------

export interface PunchInput {
  /** location read at the moment of the punch (null = refused / not available) */
  gps: GpsReading | null;
  /** branch QR code scanned or typed */
  qr?: string;
  /** live selfie from the front camera (JPEG data URL): no punch without it */
  selfie: string;
}

export interface PunchResult extends ActionState {
  /** saved, but a manager has to review it */
  review?: boolean;
  /** the QR code was refused: it must be scanned again */
  badQr?: boolean;
}

function cleanReading(g: unknown): GpsReading | null {
  if (!g || typeof g !== "object") return null;
  const r = g as Record<string, unknown>;
  const lat = Number(r.lat);
  const lng = Number(r.lng);
  const acc = Number(r.accuracyM);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isFinite(acc) || acc < 0) return null;
  return { lat, lng, accuracyM: Math.min(acc, 100_000), capturedAt: String(r.capturedAt ?? "").slice(0, 40) };
}

/**
 * Records a punch. Server time (Asia/Kolkata business date) is the official
 * time; the phone's clock is never used. A punch is saved only when the
 * server answers OK: there is no offline queue.
 */
export async function punchAction(kind: "in" | "out", input: PunchInput): Promise<PunchResult> {
  const ctx = await getEmployee();
  if (!ctx) return { error: "Your session has expired. Please log in again." };
  if (ctx.login.mustChangePassword) return { error: "Change your temporary password first." };
  if (kind !== "in" && kind !== "out") return { error: "Unknown action." };
  const { employee, branch } = ctx;
  const settings = await branchAttendance(branch.id);
  const photo = readJpeg(input?.selfie, SELFIE_MAX_BYTES);
  if (!photo) return { error: "A live selfie is needed for every punch. Take the selfie and try again." };
  const now = new Date();
  const at = now.toISOString();
  const date = todayIST(now);
  const gps = checkGps(settings, cleanReading(input?.gps));

  let qrCode: string | null = null;
  if (settings.qrEnabled) {
    const checked = await checkQr(branch, String(input?.qr ?? ""), now.getTime());
    if ("error" in checked) return { error: checked.error, badQr: true };
    qrCode = checked.code;
  }
  const review = gpsNeedsReview(settings, gps);
  const where = gps.lat === null ? "Location was not shared." : gps.result === "Captured" ? `Location saved${gps.distanceM !== null ? `, ${formatDistance(gps.distanceM)} from branch` : ""}.` : `Location: ${locationText(gps).toLowerCase()}.`;
  if (review && settings.outsidePolicy === "reject") {
    const why =
      gps.result === "Location denied"
        ? "your location was not available"
        : gps.result === "Low accuracy"
          ? `the GPS reading was not accurate enough (about ${gps.accuracyM} m)`
          : `you are outside the branch: ${formatDistance(gps.distanceM ?? 0)} away (allowed ${formatDistance(settings.radiusM)})`;
    return { error: `Your punch was not saved because ${why}. Try again at the branch, or ask your manager to enter your attendance manually.` };
  }
  const reviewText = `Your request is going to your manager for review because ${
    gps.result === "Outside radius"
      ? `you punched ${kind} from outside the branch (${formatDistance(gps.distanceM ?? 0)} away)`
      : gps.result === "Low accuracy"
        ? "your phone could not find your exact location"
        : "your location was not shared"
  }.`;
  const note = review ? `${kind === "in" ? "Punch in" : "Punch out"}: ${gps.result.toLowerCase()}${gps.distanceM !== null ? ` (${gps.distanceM} m from branch)` : ""}` : "";
  const actor = `${employee.employeeCode} (employee app)`;
  const id = attendanceRecordId(branch.id, employee.id, date);
  const store = getStore();
  const notes = (old = "") => [...new Set([...old.split(" · "), note, SELFIE_NOTE])].filter(Boolean).join(" · ");
  const checking = "Your manager will verify your selfie.";
  let selfie: string;
  try {
    selfie = await savePhoto(["adv", employee.dealerId, employee.branchId, "attendance", date.slice(0, 7), date].join("/"), `${employee.employeeCode.replace(/[^A-Za-z0-9]/g, "")}-${kind}`, photo);
  } catch (e) {
    console.error("Selfie not saved", e);
    return { error: "Your selfie could not be saved, so the punch was NOT saved. Try again in a minute, or ask your manager for a manual entry." };
  }

  const result = await store.transaction(async (tx): Promise<PunchResult> => {
    const rec = await tx.get("attendance", id);
    if (kind === "in") {
      if (rec?.punchInAt) return { error: `You already punched in today at ${istTime(rec.punchInAt)}.` };
      if (rec) return { error: `Today's attendance is already marked by your manager${rec.status ? ` (${rec.status})` : ""}. Ask them if it needs a change.` };
      const created: EmployeeAttendance = await tx.create("attendance", {
        id,
        dealerId: employee.dealerId,
        branchId: employee.branchId,
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        employeeName: employee.name,
        department: employee.department ?? "",
        date,
        month: date.slice(0, 7),
        punchInAt: at,
        punchOutAt: null,
        durationMin: null,
        gpsIn: gps,
        gpsOut: null,
        selfieIn: selfie,
        qrIn: settings.qrEnabled ? true : null,
        qrOut: null,
        qrInCode: qrCode ?? "",
        status: null,
        source: "EMPLOYEE_PWA",
        approval: "Pending",
        reviewNote: notes(),
        reason: "",
        enteredBy: actor,
        enteredAt: at,
        approvedBy: "",
        approvedAt: "",
        rejectReason: "",
        pendingChange: null,
      });
      await writeAttendanceAudit(tx, created, { action: "punch_in", before: null, after: created, actor });
      return { ok: true, review, message: `Punched in at ${istTime(at)}. ${review ? reviewText : where} ${checking}` };
    }
    if (!rec || !rec.punchInAt || rec.source !== "EMPLOYEE_PWA" || rec.approval === "Rejected") return { error: "No punch in found for today, so punch out is not possible. Ask your manager to correct your attendance." };
    if (rec.punchOutAt) return { error: `You already punched out today at ${istTime(rec.punchOutAt)}.` };
    if (qrCode && qrCode === rec.qrInCode) return { badQr: true, error: "This QR code was already used for your punch in. Wait for the code on the branch screen to change and scan again." };
    const updated = await tx.update("attendance", id, {
      punchOutAt: at,
      durationMin: minutesBetween(rec.punchInAt, at),
      gpsOut: gps,
      selfieOut: selfie,
      qrOut: settings.qrEnabled ? true : null,
      status: "Present",
      approval: "Pending",
      reviewNote: notes(rec.approval === "Pending" ? rec.reviewNote : ""),
    });
    await writeAttendanceAudit(tx, updated, { action: "punch_out", before: rec, after: updated, actor });
    return { ok: true, review, message: `Punched out at ${istTime(at)}. ${review ? reviewText : where} ${checking}` };
  }).catch(async (e) => {
    await removeFile(selfie);
    throw e;
  });
  if (!result.ok) await removeFile(selfie); // refused: no photo without a punch
  if (result.ok) revalidatePath("/staff", "layout");
  return result;
}
