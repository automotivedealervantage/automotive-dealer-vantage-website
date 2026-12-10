import type { Metadata } from "next";
import { MonthSelect } from "@/components/staff/MonthSelect";
import { StaffShell } from "@/components/staff/StaffShell";
import { isMonth, monthName, prevMonth } from "@/lib/attendance";
import { formatDate, todayIST } from "@/lib/dates";
import { ownLeave, ownMonth } from "@/server/employee/data";
import { requireEmployee } from "@/server/employee/session";

export const metadata: Metadata = { title: "My Attendance" };

export default async function StaffAttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireEmployee();
  const sp = await searchParams;
  const current = todayIST().slice(0, 7);
  const months = [current];
  for (let i = 0; i < 11; i++) months.push(prevMonth(months[months.length - 1]));
  const want = typeof sp.month === "string" ? sp.month : "";
  const month = isMonth(want) && months.includes(want) ? want : current;
  const { lines, counts } = await ownMonth(ctx, month);
  const year = month.slice(0, 4);
  const leave = await ownLeave(ctx, year);
  return (
    <StaffShell ctx={ctx} active="attendance">
      <section className="st-card">
        <h2>My Attendance</h2>
        <MonthSelect months={months.map((m) => ({ value: m, label: monthName(m) }))} value={month} path="/staff/attendance" />
        <div className="st-tiles">
          <div className="st-tile t-green">
            <b>{counts.Present}</b>
            <span>Present</span>
          </div>
          <div className="st-tile t-red">
            <b>{counts.Absent}</b>
            <span>Absent</span>
          </div>
          <div className="st-tile t-orange">
            <b>{counts["Half Day"]}</b>
            <span>Half day</span>
          </div>
          <div className="st-tile t-blue">
            <b>{counts.Leave}</b>
            <span>Leave</span>
          </div>
        </div>
        <p className="st-muted" style={{ margin: "10px 0 0" }}>
          Weekly off: {counts["Weekly Off"]}
          {counts.Pending ? ` · Waiting for approval: ${counts.Pending}` : ""}
        </p>
      </section>
      <section className="st-card">
        <h2>
          Day by day<small>{monthName(month)}</small>
        </h2>
        {lines.length === 0 ? (
          <p className="st-muted">No days yet in this month.</p>
        ) : (
          <table className="st-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>In / Out</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.date}>
                  <td>
                    {formatDate(l.date).slice(0, 6)}
                    <small>{new Date(`${l.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}</small>
                  </td>
                  <td>
                    {l.punchIn === "—" && l.punchOut === "—" ? "—" : `${l.punchIn} – ${l.punchOut}`}
                    {l.duration !== "—" && <small>{l.duration}</small>}
                  </td>
                  <td>
                    <span className={`st-pill t-${l.tone || "gray"}`}>{l.state}</span>
                    {l.source && <small>{l.source}</small>}
                    {l.note && <small>{l.note}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="st-card" id="leave">
        <h2>
          Leave details<small>{year}</small>
        </h2>
        <div className="st-tiles">
          <div className="st-tile t-blue">
            <b>{leave.totals.leave}</b>
            <span>Leave days</span>
          </div>
          <div className="st-tile t-orange">
            <b>{leave.totals.halfDay}</b>
            <span>Half days</span>
          </div>
          <div className="st-tile t-red">
            <b>{leave.totals.absent}</b>
            <span>Absent</span>
          </div>
        </div>
        {leave.totals.pending > 0 && <p className="st-muted">Waiting for approval: {leave.totals.pending}</p>}
        {leave.lines.length === 0 ? (
          <p className="st-muted">No leave, half day or absence in {year}.</p>
        ) : (
          <table className="st-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {leave.lines.slice(0, 60).map((l) => (
                <tr key={l.date}>
                  <td>{formatDate(l.date)}</td>
                  <td>{l.status}</td>
                  <td>
                    {l.approval}
                    {l.reason && <small>{l.reason}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </StaffShell>
  );
}
