"use client";

import { useRef, useState } from "react";
import { CalendarLegend, MonthGrid } from "@/components/attendance/AttendanceCalendar";
import { dayMark, monthName, weekdayOf, WEEKDAYS } from "@/lib/attendance";
import { formatDate, todayIST } from "@/lib/dates";
import type { DayLine, PunchPlace } from "@/server/employee/data";

const FILTERS: { key: string; label: string; match: (l: DayLine) => boolean }[] = [
  { key: "all", label: "All", match: () => true },
  { key: "present", label: "Present", match: (l) => l.state.startsWith("Present") || l.state === "Punched in" },
  { key: "absent", label: "Absent", match: (l) => l.state.startsWith("Absent") },
  { key: "leave", label: "Leave", match: (l) => l.state.startsWith("Leave") },
  { key: "half", label: "Half day", match: (l) => l.state.startsWith("Half") },
  { key: "late", label: "Late / early", match: (l) => l.flags.some((f) => /^(Late|Early)/.test(f)) },
  { key: "problem", label: "Needs action", match: (l) => (l.state === "Not marked" && l.date < todayIST()) || l.state === "Rejected" || l.state === "Missing punch out" },
];

function Place({ label, place }: { label: string; place: PunchPlace | null }) {
  if (!place) return null;
  return (
    <div>
      <span>{label}</span>
      <b>
        {place.text}
        {place.map && (
          <>
            {" "}
            <a href={place.map} target="_blank" rel="noopener noreferrer">
              Map
            </a>
          </>
        )}
      </b>
    </div>
  );
}

/** The employee's month: calendar, filters, and the details of the selected day. `lines` are newest first. */
export function StaffMonth({ month, today, lines }: { month: string; today: string; lines: DayLine[] }) {
  const [filter, setFilter] = useState("all");
  const [picked, setPicked] = useState(lines[0]?.date ?? "");
  const detail = useRef<HTMLElement>(null);
  const pick = (date: string) => {
    setPicked(date);
    requestAnimationFrame(() => detail.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const byDate = new Map(lines.map((l) => [l.date, l]));
  const day = byDate.get(picked);
  const active = FILTERS.find((f) => f.key === filter)!;
  const shown = lines.filter(active.match);
  return (
    <>
      <section className="st-card">
        <h2>Calendar</h2>
        <div className="st-chips" role="group" aria-label="Show">
          {FILTERS.filter((f) => f.key === "all" || f.key === filter || lines.some(f.match)).map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label} {f.key !== "all" && lines.filter(f.match).length}
            </button>
          ))}
        </div>
        <MonthGrid
          month={month}
          day={(date) => {
            const l = byDate.get(date);
            const m = dayMark(l?.state ?? "");
            const cls = ["cal-day", `t-${m.tone}`, m.code && m.code !== "?" ? "is-marked" : "", date === today ? "is-today" : "", !l ? "is-future" : active.match(l) ? "" : "is-dim"].filter(Boolean).join(" ");
            return (
              <button key={date} type="button" className={cls} disabled={!l} aria-pressed={date === picked} aria-label={`${formatDate(date)}${l ? `: ${l.state}` : ""}`} onClick={() => pick(date)}>
                <span className="cal-top">{Number(date.slice(8))}</span>
                {m.code && <span className="cal-state">{m.code}</span>}
              </button>
            );
          }}
        />
        <details className="st-legend">
          <summary>What the letters mean</summary>
          <CalendarLegend />
        </details>
      </section>
      {day && (
        <section ref={detail} className="st-card st-day" aria-live="polite">
          <div className="st-row">
            <h2 style={{ margin: 0 }}>
              {formatDate(day.date)}
              <small>{WEEKDAYS[weekdayOf(day.date)]}</small>
            </h2>
            <span className={`st-pill t-${day.tone || "gray"}`}>{day.state}</span>
          </div>
          <div className="st-list" style={{ marginTop: 8 }}>
            <div>
              <span>Punch in</span>
              <b>{day.punchIn}</b>
            </div>
            <Place label="Punch in location" place={day.locationIn} />
            <div>
              <span>Punch out</span>
              <b>{day.punchOut}</b>
            </div>
            <Place label="Punch out location" place={day.locationOut} />
            <div>
              <span>Worked</span>
              <b>{day.duration}</b>
            </div>
            {day.source && (
              <div>
                <span>Marked by</span>
                <b>{day.source.startsWith("MANUAL") ? "Manager" : "Employee app"}</b>
              </div>
            )}
          </div>
          {day.flags.length > 0 && <p className="st-flag">{day.flags.join(", ")}</p>}
          {day.note && <p className="st-muted">{day.note}</p>}
          {(day.state === "Not marked" || day.state === "Missing punch out") && day.date < today && <p className="st-muted">Ask your manager to correct this day with a manual entry.</p>}
        </section>
      )}
      <section className="st-card">
        <h2>
          Day by day<small>{filter === "all" ? monthName(month) : `${active.label}, ${monthName(month)}`}</small>
        </h2>
        {shown.length === 0 ? (
          <p className="st-muted">No days to show.</p>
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
              {shown.map((l) => (
                <tr key={l.date}>
                  <td>
                    {formatDate(l.date).slice(0, 6)}
                    <small>{WEEKDAYS[weekdayOf(l.date)].slice(0, 3)}</small>
                  </td>
                  <td>
                    {l.punchIn === "—" && l.punchOut === "—" ? "—" : `${l.punchIn} – ${l.punchOut}`}
                    {l.duration !== "—" && <small>{l.duration}</small>}
                    {l.flags.length > 0 && <small>{l.flags.join(", ")}</small>}
                  </td>
                  <td>
                    <span className={`st-pill t-${l.tone || "gray"}`}>{l.state}</span>
                    {l.note && <small>{l.note}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
