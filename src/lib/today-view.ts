import type { Row } from "./db/types";
import { addDays, type LocalDate } from "@/modules/scheduling/dates";

/**
 * Builds the "Vandaag" overview from database rows. Pure: no I/O, so it can be tested without a database.
 * Overdue and due dates come from the scheduling service; this only groups and counts them.
 */

export interface TaskItem {
  occurrenceId: string;
  taskId: string;
  title: string;
  description: string | null;
  roomName: string | null;
  dueDate: LocalDate;
  estimatedMinutes: number | null;
  completed: boolean;
  overdue: boolean;
}

export interface TodayView {
  overdue: TaskItem[];
  today: TaskItem[];
  upcoming: TaskItem[];
  todayProgress: { done: number; total: number };
  /** The last seven days including today. */
  weekProgress: { done: number; total: number };
}

export interface TodayInput {
  today: LocalDate;
  /** Occurrences from today minus six days up to today plus seven days, all statuses. */
  occurrences: Row<"task_occurrences">[];
  /** Scheduled occurrences before today, of any age. */
  overdue: Row<"task_occurrences">[];
  tasks: Row<"tasks">[];
  rooms: Row<"rooms">[];
}

const UPCOMING_DAYS = 7;
const WEEK_DAYS = 6;

export function buildTodayView(input: TodayInput): TodayView {
  const { today } = input;
  const tasks = new Map(input.tasks.map((t) => [t.id, t]));
  const rooms = new Map(input.rooms.map((r) => [r.id, r.name]));

  const toItem = (o: Row<"task_occurrences">): TaskItem | null => {
    const task = tasks.get(o.task_id);
    if (!task) return null; // archived tasks are not shown
    return {
      occurrenceId: o.id,
      taskId: task.id,
      title: task.title,
      description: task.description,
      roomName: task.room_id ? (rooms.get(task.room_id) ?? null) : null,
      dueDate: o.due_date,
      estimatedMinutes: task.estimated_minutes,
      completed: o.status === "completed",
      overdue: o.status === "scheduled" && o.due_date < today,
    };
  };

  const byTitle = (a: TaskItem, b: TaskItem) =>
    a.title.localeCompare(b.title, "nl-BE");

  // Overdue items come from their own query, so they are never missing.
  const seen = new Set<string>();
  const overdue: TaskItem[] = [];
  for (const o of input.overdue) {
    const item = toItem(o);
    if (item && !seen.has(item.occurrenceId)) {
      seen.add(item.occurrenceId);
      overdue.push(item);
    }
  }

  const todayItems: TaskItem[] = [];
  const upcoming: TaskItem[] = [];
  const weekStart = addDays(today, -WEEK_DAYS);
  const upcomingEnd = addDays(today, UPCOMING_DAYS);
  let weekDone = 0;
  let weekTotal = 0;

  for (const o of input.occurrences) {
    const item = toItem(o);
    if (!item) continue;

    if (
      o.due_date === today &&
      (o.status === "scheduled" || o.status === "completed")
    ) {
      todayItems.push(item);
    } else if (
      o.status === "scheduled" &&
      o.due_date > today &&
      o.due_date <= upcomingEnd
    ) {
      upcoming.push(item);
    }

    const inWeek = o.due_date >= weekStart && o.due_date <= today;
    if (inWeek && (o.status === "scheduled" || o.status === "completed")) {
      weekTotal++;
      if (o.status === "completed") weekDone++;
    }
  }

  todayItems.sort(byTitle);
  upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || byTitle(a, b));
  overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || byTitle(a, b));

  return {
    overdue,
    today: todayItems,
    upcoming,
    todayProgress: {
      done: todayItems.filter((i) => i.completed).length,
      total: todayItems.length,
    },
    weekProgress: { done: weekDone, total: weekTotal },
  };
}
