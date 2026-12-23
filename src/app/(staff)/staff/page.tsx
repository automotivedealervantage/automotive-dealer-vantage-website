import type { Metadata } from "next";
import { after } from "next/server";
import { Icon } from "@/components/Icon";
import { InstallApp } from "@/components/staff/InstallApp";
import { LiveClock } from "@/components/staff/LiveClock";
import { PhoneAlerts } from "@/components/staff/PunchReminder";
import { PunchPanel } from "@/components/staff/PunchPanel";
import { StaffShell } from "@/components/staff/StaffShell";
import { StaffTasks } from "@/components/staff/StaffTasks";
import { attendanceSettingsOf, attendanceState, formatMinutes, isWeeklyOff, istTime, minutesBetween, prevMonth, punchDeadlines, readQrCode, sourceLabel, timingFlags } from "@/lib/attendance";
import { addDays, formatDate, todayIST } from "@/lib/dates";
import { StaffWeek } from "@/components/staff/StaffWeek";
import { punchAction } from "@/server/employee/actions";
import { ownMonth, punchPlace, toneOf } from "@/server/employee/data";
import { requireEmployee } from "@/server/employee/session";
import { attendanceRecordId } from "@/server/modules/attendance";
import { runAlertRemindersQuietly } from "@/server/modules/vehicleAlerts";
import { taskCounts } from "@/server/employee/tasks";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Home" };

export default async function StaffHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireEmployee();
  // the day's alert reminders, after the page is sent (does nothing once done for the day)
  after(() => runAlertRemindersQuietly(ctx.employee.dealerId));
  const sp = await searchParams;
  const today = todayIST();
  const weekStart = addDays(today, -6);
  const [thisMonth, lastMonth] = await Promise.all([ownMonth(ctx, today.slice(0, 7)), weekStart.slice(0, 7) < today.slice(0, 7) ? ownMonth(ctx, prevMonth(today.slice(0, 7))) : null]);
  const week = [...thisMonth.lines, ...(lastMonth?.lines ?? [])].filter((l) => l.date >= weekStart).reverse();
  const [rec, counts] = await Promise.all([getStore().get("attendance", attendanceRecordId(ctx.branch.id, ctx.employee.id, today)), taskCounts(ctx)]);
  const settings = attendanceSettingsOf(ctx.branch);
  let state = attendanceState(rec, { today, date: today });
  if (!rec && isWeeklyOff(settings.weeklyOff, today)) state = "Weekly Off";
  const canIn = !rec;
  const canOut = !!(rec?.punchInAt && !rec.punchOutAt && rec.source === "EMPLOYEE_PWA" && rec.approval !== "Rejected");
  const worked = rec?.punchInAt ? (rec.durationMin ?? minutesBetween(rec.punchInAt, new Date().toISOString())) : null;
  const flags = timingFlags(settings, rec, { date: today, today });
  const places = [
    { label: "Punch in location", place: punchPlace(rec?.gpsIn) },
    { label: "Punch out location", place: punchPlace(rec?.gpsOut) },
  ].filter((p) => p.place);
  return (
    <StaffShell ctx={ctx} active="home" deadlines={punchDeadlines(settings, rec, today)}>
      {sp.changed && <div className="st-msg ok">Your password has been changed.</div>}
      <section className="st-card">
        <div className="st-row">
          <div>
            <div className="st-muted">{formatDate(today)}</div>
            <LiveClock />
          </div>
          <span className={`st-pill t-${toneOf(state) || "gray"}`}>{state === "Not marked" ? "Not punched in" : state}</span>
        </div>
        <div className="st-status" style={{ marginTop: 14 }}>
          <div>
            <label>Punch in</label>
            <b>{rec?.punchInAt ? istTime(rec.punchInAt) : "—"}</b>
          </div>
          <div>
            <label>Punch out</label>
            <b>{rec?.punchOutAt ? istTime(rec.punchOutAt) : "—"}</b>
          </div>
          <div>
            <label>{rec?.punchOutAt ? "Worked" : "So far"}</label>
            <b>{worked !== null ? formatMinutes(worked) : "—"}</b>
          </div>
        </div>
        {places.length > 0 && (
          <div className="st-list" style={{ marginTop: 10 }}>
            {places.map(({ label, place }) => (
              <div key={label}>
                <span>{label}</span>
                <b>
                  {place!.text}
                  {place!.map && (
                    <>
                      {" "}
                      <a href={place!.map} target="_blank" rel="noopener noreferrer">
                        Map
                      </a>
                    </>
                  )}
                </b>
              </div>
            ))}
          </div>
        )}
        {flags.length > 0 && <p className="st-flag">{flags.join(", ")}</p>}
        {rec && rec.source === "MANUAL" && (
          <p className="st-muted" style={{ margin: "10px 0 0" }}>
            Marked by your manager ({sourceLabel(rec)}).
          </p>
        )}
        {rec?.approval === "Pending" && rec.reviewNote && (
          <p className="st-muted" style={{ margin: "10px 0 0" }}>
            Waiting for manager review: {rec.reviewNote}.
          </p>
        )}
        {rec?.approval === "Rejected" && <div className="st-msg err">Today&apos;s attendance was rejected: {rec.rejectReason}. Talk to your manager.</div>}
        <PunchPanel punch={punchAction} canIn={canIn} canOut={canOut} mustLocate={settings.geofenceEnabled && settings.outsidePolicy === "reject"} needQr={settings.qrEnabled} scannedQr={canIn || canOut ? readQrCode(typeof sp.qr === "string" ? sp.qr : "") : ""} worked={formatMinutes(worked)} />
        <details className="st-legend">
          <summary>How a punch works</summary>
          <div className="st-checks">
            <div>
              <Icon name="users" size={18} />
              <span>
                <b>Selfie</b>
                Live photo from the front camera at each punch; your manager verifies it
              </span>
            </div>
            <div>
              <Icon name="pin" size={18} />
              <span>
                <b>Location</b>
                {settings.geofenceEnabled ? `Saved at each punch; must be within ${settings.radiusM} m of the branch` : "Saved at each punch, never in between"}
              </span>
            </div>
            <div>
              <Icon name="grid" size={18} />
              <span>
                <b>Branch QR</b>
                {settings.qrEnabled ? "Scan the code on the branch screen" : "Not needed for this branch"}
              </span>
            </div>
          </div>
          <p className="st-muted" style={{ margin: "12px 0 0" }}>
            Server time (IST) is used for every punch. Forgot to punch? Ask your manager for a manual entry.
          </p>
        </details>
      </section>
      <InstallApp />
      <StaffTasks counts={counts} />
      <PhoneAlerts shiftStart={settings.shiftStart ?? ""} shiftEnd={settings.shiftEnd ?? ""} graceMin={settings.graceMin ?? 0} />
      <StaffWeek days={week} />
    </StaffShell>
  );
}
