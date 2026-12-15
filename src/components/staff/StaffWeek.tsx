import Link from "@/components/AppLink";
import { dayMark, weekdayOf, WEEKDAYS_SHORT } from "@/lib/attendance";
import type { DayLine } from "@/server/employee/data";
import "@/components/attendance/calendar.css";

/** The last seven days on the home screen. */
export function StaffWeek({ days }: { days: DayLine[] }) {
  return (
    <section className="st-card">
      <div className="st-row" style={{ marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Last 7 days</h2>
        <Link href="/staff/attendance">Open calendar</Link>
      </div>
      <div className="st-week">
        {days.map((d) => {
          const m = dayMark(d.state);
          return (
            <div key={d.date} title={d.state}>
              {WEEKDAYS_SHORT[weekdayOf(d.date)]}
              <b>{Number(d.date.slice(8))}</b>
              <span className={`mark t-${m.tone}`}>{m.code || "–"}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
