import { formatDate } from "@/lib/dates";
import type { EmployeeAlert } from "@/server/employee/alerts";

/** Customer vehicle alerts the employee has to follow up. Nothing is shown when there are none. */
export function StaffAlerts({ alerts }: { alerts: EmployeeAlert[] }) {
  if (!alerts.length) return null;
  return (
    <section className="st-card">
      <h2>Your customer alerts ({alerts.length})</h2>
      <div className="st-alerts">
        {alerts.map((a) => (
          <div key={a.id}>
            <div className="st-row">
              <b>{a.issue}</b>
              {a.targetDate && <span className={`st-pill t-${a.due === "Overdue" ? "red" : a.due === "Due today" ? "orange" : "gray"}`}>{a.due === "Upcoming" ? formatDate(a.targetDate) : a.due}</span>}
            </div>
            <div className="st-muted">
              {a.customerName} · {a.registrationNo || a.frameNo}
              {a.registrationNo && ` · ${a.frameNo}`}
            </div>
            <div className="st-muted">
              {a.alertNo}
              {a.due === "Overdue" && ` · target date was ${formatDate(a.targetDate)}`}
              {a.escalatedFrom && ` · escalated, assigned to ${a.escalatedFrom}`}
            </div>
          </div>
        ))}
      </div>
      <p className="st-muted" style={{ margin: "10px 0 0" }}>
        When the issue is solved, give the proof to your branch: it is marked resolved in the DMS.
      </p>
    </section>
  );
}
