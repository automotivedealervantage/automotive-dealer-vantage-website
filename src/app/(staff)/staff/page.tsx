import type { Metadata } from "next";
import { InstallApp } from "@/components/staff/InstallApp";
import { LiveClock } from "@/components/staff/LiveClock";
import { PunchPanel } from "@/components/staff/PunchPanel";
import { StaffShell } from "@/components/staff/StaffShell";
import { attendanceSettingsOf, attendanceState, formatMinutes, isWeeklyOff, istTime, minutesBetween, sourceLabel } from "@/lib/attendance";
import { formatDate, todayIST } from "@/lib/dates";
import { punchAction } from "@/server/employee/actions";
import { toneOf } from "@/server/employee/data";
import { requireEmployee } from "@/server/employee/session";
import { attendanceRecordId } from "@/server/modules/attendance";
import { getStore } from "@/server/store";

export const metadata: Metadata = { title: "Home" };

export default async function StaffHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireEmployee();
  const sp = await searchParams;
  const today = todayIST();
  const rec = await getStore().get("attendance", attendanceRecordId(ctx.branch.id, ctx.employee.id, today));
  const settings = attendanceSettingsOf(ctx.branch);
  let state = attendanceState(rec, { today, date: today });
  if (!rec && isWeeklyOff(settings.weeklyOff, today)) state = "Weekly Off";
  const canIn = !rec;
  const canOut = !!(rec?.punchInAt && !rec.punchOutAt && rec.source === "EMPLOYEE_PWA" && rec.approval !== "Rejected");
  const worked = rec?.punchInAt ? (rec.durationMin ?? minutesBetween(rec.punchInAt, new Date().toISOString())) : null;
  return (
    <StaffShell ctx={ctx} active="home">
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
        <PunchPanel punch={punchAction} canIn={canIn} canOut={canOut} needGps={settings.geofenceEnabled} needQr={settings.qrEnabled} />
        <div className="st-checks">
          <div>
            <span aria-hidden>📍</span>
            <span>
              <b>Location</b>
              {settings.geofenceEnabled ? `Checked at punch time (within ${settings.radiusM} m of the branch)` : "Not checked for this branch"}
            </span>
          </div>
          <div>
            <span aria-hidden>▦</span>
            <span>
              <b>Branch QR</b>
              {settings.qrEnabled ? "Scan the code on the branch screen" : "Not needed for this branch"}
            </span>
          </div>
        </div>
        <p className="st-muted" style={{ margin: "12px 0 0" }}>
          Server time (IST) is used for every punch. Forgot to punch? Ask your manager for a manual entry.
        </p>
      </section>
      <InstallApp />
    </StaffShell>
  );
}
