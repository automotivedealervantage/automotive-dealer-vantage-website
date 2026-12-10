"use client";

import { useRouter } from "next/navigation";

/** Month dropdown that reloads the page for the chosen month. */
export function MonthSelect({ months, value, path }: { months: { value: string; label: string }[]; value: string; path: string }) {
  const router = useRouter();
  return (
    <div className="st-month">
      <label htmlFor="st-month" className="st-muted">
        Month
      </label>
      <select id="st-month" value={value} onChange={(e) => router.push(`${path}?month=${e.target.value}`)}>
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>
    </div>
  );
}
