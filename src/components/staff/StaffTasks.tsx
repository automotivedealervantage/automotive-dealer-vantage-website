import Link from "@/components/AppLink";
import { Icon } from "@/components/Icon";
import { TASK_LABELS, type taskCounts, type TaskKind } from "@/server/employee/tasks";

const ICONS: Record<TaskKind, Parameters<typeof Icon>[0]["name"]> = { jobs: "wrench", complaints: "chat", alerts: "bell", calls: "phone", psf: "clipboard" };

/** Open work of the employee on the home screen. */
export function StaffTasks({ counts }: { counts: Awaited<ReturnType<typeof taskCounts>> }) {
  if (!counts.length) return null;
  return (
    <section>
      <h2 className="st-heading">Your tasks</h2>
      <div className="st-tiles-nav">
        {counts.map(({ kind, count }) => (
          <Link key={kind} href={`/staff/tasks?kind=${kind}`} className={count ? "has-work" : undefined}>
            <Icon name={ICONS[kind]} size={20} />
            <b>{count ?? "View"}</b>
            <span>{TASK_LABELS[kind]}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
