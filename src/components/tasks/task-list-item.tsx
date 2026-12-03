import type { TaskItem } from "@/lib/today-view";
import { CompleteButton } from "./complete-button";

interface TaskListItemProps {
  item: TaskItem;
  /** Short facts shown under the title, for example the day and the room. */
  meta: string[];
  /** Shown as a warning badge, for example "2 dagen te laat". */
  lateLabel?: string | null;
  /** Whether the task can be completed from this list. Upcoming tasks cannot be completed yet. */
  canComplete: boolean;
}

export function TaskListItem({
  item,
  meta,
  lateLabel,
  canComplete,
}: TaskListItemProps) {
  return (
    <li className={`task-item${item.completed ? " is-done" : ""}`}>
      <div className="task-main">
        <div className="task-title-row">
          <span className="task-title">{item.title}</span>
          {lateLabel ? (
            <span className="badge badge-danger">{lateLabel}</span>
          ) : null}
          {item.completed ? (
            <span className="badge badge-brand">Afgerond</span>
          ) : null}
        </div>
        {meta.length > 0 ? (
          <p className="task-meta muted">{meta.join(" · ")}</p>
        ) : null}
        {item.description ? (
          <details className="instructions">
            <summary>Instructies</summary>
            <p>{item.description}</p>
          </details>
        ) : null}
      </div>
      {canComplete && !item.completed ? (
        <CompleteButton occurrenceId={item.occurrenceId} title={item.title} />
      ) : null}
    </li>
  );
}
