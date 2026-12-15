import "server-only";
import { attendanceSettingsOf, attendanceState, formatMinutes, isWeeklyOff, istTime, locationText, locationTone, mapUrl, monthDates, sourceLabel, timingFlags } from "@/lib/attendance";
import { todayIST } from "@/lib/dates";
import type { EmployeeAttendance, GpsEvidence, SalarySlip } from "@/lib/types";
import { getStore } from "@/server/store";
import type { EmployeeContext } from "./session";

/**
 * Employee app reads. Every query is fixed to the logged-in employee's own
 * branch + employee id; nothing comes from the request.
 */

export async function ownAttendance(ctx: EmployeeContext, month: string): Promise<EmployeeAttendance[]> {
  return getStore().list("attendance", { branchId: ctx.employee.branchId, employeeId: ctx.employee.id, month });
}

export interface DayLine {
  date: string;
  state: string;
  tone: string;
  punchIn: string;
  punchOut: string;
  duration: string;
  source: string;
  flags: string[];
  locationIn: PunchPlace | null;
  locationOut: PunchPlace | null;
  note: string;
}

export interface PunchPlace {
  text: string;
  tone: string;
  map: string;
}

export function punchPlace(g: GpsEvidence | null | undefined): PunchPlace | null {
  const text = locationText(g);
  return text ? { text, tone: locationTone(g), map: mapUrl(g) } : null;
}

export function toneOf(state: string): string {
  if (state.endsWith("(pending)")) return "teal";
  if (state.startsWith("Present")) return "green";
  if (state.startsWith("Absent") || state === "Rejected" || state === "Missing punch out") return "red";
  if (state.startsWith("Half")) return "orange";
  if (state.startsWith("Leave")) return "purple";
  if (state.startsWith("Weekly")) return "blue";
  if (state === "Punched in") return "blue";
  return "";
}

/** One line per date of the month up to today (latest first). */
export async function ownMonth(ctx: EmployeeContext, month: string): Promise<{ lines: DayLine[]; counts: Record<string, number> }> {
  const today = todayIST();
  const records = new Map((await ownAttendance(ctx, month)).map((r) => [r.date, r]));
  const settings = attendanceSettingsOf(ctx.branch);
  const joined = ctx.employee.joiningDate ?? "";
  const counts: Record<string, number> = { Present: 0, Absent: 0, "Half Day": 0, Leave: 0, "Weekly Off": 0, Pending: 0 };
  const lines: DayLine[] = [];
  for (const date of monthDates(month)) {
    if (date > today) break;
    const r = records.get(date);
    let state = attendanceState(r, { today, date });
    if (!r && isWeeklyOff(settings.weeklyOff, date)) state = "Weekly Off";
    if (!r && joined && date < joined) state = "Not joined";
    if (r?.approval === "Pending" || r?.pendingChange) counts.Pending++;
    if (r?.status && r.approval === "Approved") counts[r.status]++;
    else if (!r && state === "Weekly Off") counts["Weekly Off"]++;
    lines.push({
      date,
      state,
      tone: toneOf(state),
      punchIn: r?.punchInAt ? istTime(r.punchInAt) : "—",
      punchOut: r?.punchOutAt ? istTime(r.punchOutAt) : "—",
      duration: r?.durationMin != null ? formatMinutes(r.durationMin) : "—",
      source: r ? sourceLabel(r) : "",
      flags: timingFlags(settings, r, { date, today }),
      locationIn: punchPlace(r?.gpsIn),
      locationOut: punchPlace(r?.gpsOut),
      note: r?.approval === "Rejected" ? `Rejected: ${r.rejectReason}` : r?.pendingChange ? "Correction waiting for approval" : r?.approval === "Pending" ? r.reviewNote || "Waiting for manager approval" : "",
    });
  }
  return { lines: lines.reverse(), counts };
}

/** Own final salary slips, newest first. */
export async function ownSlips(ctx: EmployeeContext): Promise<SalarySlip[]> {
  const slips = await getStore().list("salarySlips", { branchId: ctx.employee.branchId, employeeId: ctx.employee.id });
  return slips.filter((s) => s.status === "Final").sort((a, b) => b.month.localeCompare(a.month));
}

export interface LeaveLine {
  date: string;
  status: string;
  approval: string;
  reason: string;
}

/**
 * Own leave details of a calendar year: full-day leave, half days and absences
 * (approved, waiting for approval or rejected), newest first.
 */
export async function ownLeave(ctx: EmployeeContext, year: string): Promise<{ lines: LeaveLine[]; totals: { leave: number; halfDay: number; absent: number; pending: number } }> {
  const all = await getStore().list("attendance", { branchId: ctx.employee.branchId, employeeId: ctx.employee.id });
  const lines = all
    .filter((r) => r.date.startsWith(`${year}-`))
    .map((r) => ({ r, status: r.pendingChange?.status ?? r.status }))
    .filter(({ status }) => status === "Leave" || status === "Half Day" || status === "Absent")
    .sort((a, b) => b.r.date.localeCompare(a.r.date))
    .map(({ r, status }) => ({
      date: r.date,
      status: status!,
      approval: r.pendingChange ? "Waiting for approval" : r.approval === "Pending" ? "Waiting for approval" : r.approval,
      reason: r.approval === "Rejected" ? r.rejectReason : r.pendingChange?.reason || r.reason,
    }));
  const approved = lines.filter((l) => l.approval === "Approved");
  return {
    lines,
    totals: {
      leave: approved.filter((l) => l.status === "Leave").length,
      halfDay: approved.filter((l) => l.status === "Half Day").length,
      absent: approved.filter((l) => l.status === "Absent").length,
      pending: lines.filter((l) => l.approval === "Waiting for approval").length,
    },
  };
}
