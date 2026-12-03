import type { Row } from "./db/types";
import type { LocalDate } from "@/modules/scheduling/dates";

/**
 * Derives room and task status from database rows. Pure, so it can be tested without a database.
 * The scheduling service decides which occurrences exist; this only summarises them for the UI.
 */

export interface RoomSummary {
  room: Row<"rooms">;
  taskCount: number;
  /** Tasks with an occurrence due today or earlier that is not completed yet. */
  openCount: number;
}

export type TaskStatus = "overdue" | "due" | "done" | "planned";

export interface RoomTaskItem {
  task: Row<"tasks">;
  schedule: Row<"task_schedules"> | null;
  /** The occurrence to complete now: the earliest open one that is due today or earlier. */
  openOccurrence: Row<"task_occurrences"> | null;
  /** The next date the task is scheduled, today or later. */
  nextDue: LocalDate | null;
  status: TaskStatus;
}

/** Counts tasks and open work per room. Tasks without a room are left out. */
export function buildRoomSummaries(
  rooms: Row<"rooms">[],
  tasks: Row<"tasks">[],
  openOccurrences: Row<"task_occurrences">[],
): RoomSummary[] {
  const openTaskIds = new Set(openOccurrences.map((o) => o.task_id));
  return rooms.map((room) => {
    const roomTasks = tasks.filter((t) => t.room_id === room.id);
    return {
      room,
      taskCount: roomTasks.length,
      openCount: roomTasks.filter((t) => openTaskIds.has(t.id)).length,
    };
  });
}

export function buildRoomTasks(input: {
  today: LocalDate;
  tasks: Row<"tasks">[];
  schedules: Row<"task_schedules">[];
  /** All occurrences with status 'scheduled' for the household. */
  scheduled: Row<"task_occurrences">[];
  /** Occurrences completed with a completed_on of today. */
  completedToday: Row<"task_occurrences">[];
}): RoomTaskItem[] {
  const { today } = input;
  const scheduleByTask = new Map(input.schedules.map((s) => [s.task_id, s]));
  const completedTodayIds = new Set(input.completedToday.map((o) => o.task_id));

  return input.tasks
    .map((task): RoomTaskItem => {
      const mine = input.scheduled
        .filter((o) => o.task_id === task.id)
        .sort((a, b) => a.due_date.localeCompare(b.due_date));

      const openOccurrence = mine.find((o) => o.due_date <= today) ?? null;
      const nextDue = mine.find((o) => o.due_date >= today)?.due_date ?? null;

      let status: TaskStatus = "planned";
      if (openOccurrence) {
        status = openOccurrence.due_date < today ? "overdue" : "due";
      } else if (completedTodayIds.has(task.id)) {
        status = "done";
      }

      return {
        task,
        schedule: scheduleByTask.get(task.id) ?? null,
        openOccurrence,
        nextDue,
        status,
      };
    })
    .sort((a, b) => a.task.title.localeCompare(b.task.title, "nl-BE"));
}
