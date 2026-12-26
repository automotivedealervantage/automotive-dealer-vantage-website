import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "@/components/AppLink";
import { Icon } from "@/components/Icon";
import { StaffShell } from "@/components/staff/StaffShell";
import { requireEmployee } from "@/server/employee/session";
import { kindsFor, TASK_LABELS, taskLines, type TaskKind } from "@/server/employee/tasks";

export const metadata: Metadata = { title: "Tasks" };

const EMPTY: Record<TaskKind, string> = {
  jobs: "No open job card is assigned to you.",
  complaints: "No open complaint is assigned to you.",
  alerts: "No customer alert is assigned to you.",
  calls: "No customer is waiting for a service call.",
  psf: "No post service call is pending.",
};
/** rows shown; the rest come up as these are done */
const LIMIT = 50;

export default async function StaffTasksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireEmployee();
  const asked = (await searchParams).kind;
  const kinds = kindsFor(ctx);
  if (!kinds.length) redirect("/staff");
  const kind = kinds.find((k) => k === asked) ?? kinds[0];
  // the service call list reads the whole branch: only when it is opened
  const lists = new Map(await Promise.all(kinds.filter((k) => k !== "calls" || k === kind).map(async (k) => [k, await taskLines(ctx, k)] as const)));
  const lines = lists.get(kind) ?? [];
  return (
    <StaffShell ctx={ctx} active="tasks">
      <nav className="st-segments" aria-label="Kind of task">
        {kinds.map((k) => (
          <Link key={k} href={`/staff/tasks?kind=${k}`} aria-current={k === kind ? "page" : undefined}>
            {TASK_LABELS[k]}
            {lists.has(k) && <b>{lists.get(k)!.length}</b>}
          </Link>
        ))}
      </nav>
      {lines.length === 0 ? (
        <section className="st-card st-empty">
          <Icon name="check" size={30} />
          <p>{EMPTY[kind]}</p>
        </section>
      ) : (
        <div className="st-tasks">
          {lines.slice(0, LIMIT).map((l) => (
            <Link key={l.id} href={`/staff/tasks/${kind}/${encodeURIComponent(l.id)}`}>
              <span className="st-task-text">
                <b>{l.title}</b>
                <span>{l.sub}</span>
                <small>{l.note}</small>
              </span>
              <span className={`st-pill t-${l.tone}`}>{l.status}</span>
            </Link>
          ))}
        </div>
      )}
      {lines.length > LIMIT && (
        <p className="st-muted" style={{ margin: 0 }}>
          Showing the first {LIMIT} of {lines.length}, oldest first.
        </p>
      )}
    </StaffShell>
  );
}
