import type { Metadata } from "next";
import Link from "@/components/AppLink";
import { Icon } from "@/components/Icon";
import { MonthSelect } from "@/components/staff/MonthSelect";
import { StaffMonth } from "@/components/staff/StaffMonth";
import { StaffShell } from "@/components/staff/StaffShell";
import { isMonth, monthName, nextMonth, prevMonth } from "@/lib/attendance";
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
  const older = months[months.indexOf(month) + 1];
  const { lines, counts } = await ownMonth(ctx, month);
  const year = month.slice(0, 4);
  const leave = await ownLeave(ctx, year);
  return (
    <StaffShell ctx={ctx} active="attendance">
      <section className="st-card">
        <div className="st-monthnav">
          {older ? (
            <Link href={`/staff/attendance?month=${older}`} aria-label="Previous month">
              <Icon name="arrowLeft" size={20} />
            </Link>
          ) : (
            <span />
          )}
          <MonthSelect months={months.map((m) => ({ value: m, label: monthName(m) }))} value={month} path="/staff/attendance" />
          {month < current ? (
            <Link href={`/staff/attendance?month=${nextMonth(month)}`} aria-label="Next month">
              <Icon name="arrowLeft" size={20} style={{ transform: "scaleX(-1)" }} />
            </Link>
          ) : (
            <span />
          )}
        </div>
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
          <div className="st-tile t-purple">
            <b>{counts.Leave}</b>
            <span>Leave</span>
          </div>
        </div>
        <p className="st-muted" style={{ margin: "10px 0 0" }}>
          Weekly off: {counts["Weekly Off"]}
          {counts.Pending ? ` · Waiting for approval: ${counts.Pending}` : ""}
        </p>
      </section>
      <StaffMonth key={month} month={month} today={todayIST()} lines={lines} />
      <section className="st-card" id="leave">
        <h2>
          Leave details<small>{year}</small>
        </h2>
        <div className="st-tiles">
          <div className="st-tile t-purple">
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
