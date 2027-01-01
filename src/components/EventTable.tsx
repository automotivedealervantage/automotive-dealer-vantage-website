import type { HistoryEvent } from "@/lib/types";
import { stampIST } from "@/lib/vehicleFinance";

/** Automatic history, newest first. */
export function EventTable({ events }: { events: HistoryEvent[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Date and time</th>
            <th>Event</th>
            <th>Details</th>
            <th>By</th>
          </tr>
        </thead>
        <tbody>
          {[...events].reverse().map((e, i) => (
            <tr key={i}>
              <td>{stampIST(e.at)}</td>
              <td>{e.event}</td>
              <td className="wrap">{e.details}</td>
              <td>{e.by}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
