import { describe, expect, it } from "vitest";
import type { Row } from "../../src/lib/db/types";
import { buildTodayView } from "../../src/lib/today-view";
import { buildRoomSummaries, buildRoomTasks } from "../../src/lib/room-view";

const TODAY = "2026-12-03";

// Minimal row factories. Only the fields the view logic reads are filled in.
function task(
  id: string,
  title: string,
  roomId: string | null = null,
  minutes: number | null = 15,
): Row<"tasks"> {
  return {
    id,
    household_id: "h1",
    title,
    description: `Instructie voor ${title}`,
    category: "cleaning",
    room_id: roomId,
    asset_id: null,
    estimated_minutes: minutes,
    created_by: null,
    archived_at: null,
    created_at: "",
    updated_at: "",
  } as Row<"tasks">;
}

function occurrence(
  id: string,
  taskId: string,
  dueDate: string,
  status: Row<"task_occurrences">["status"] = "scheduled",
): Row<"task_occurrences"> {
  return {
    id,
    household_id: "h1",
    task_id: taskId,
    schedule_id: null,
    original_due_date: dueDate,
    due_date: dueDate,
    status,
    rescheduled_from_id: null,
    status_changed_at: "",
    created_at: "",
    updated_at: "",
  } as Row<"task_occurrences">;
}

function room(
  id: string,
  name: string,
  floor: string | null = null,
): Row<"rooms"> {
  return {
    id,
    household_id: "h1",
    name,
    floor_label: floor,
    sort_order: 0,
    icon: null,
  } as Row<"rooms">;
}

function schedule(
  taskId: string,
  mode: "FIXED" | "AFTER_COMPLETION",
  count: number,
  unit: "day" | "week" | "month" | "year",
) {
  return {
    id: `s-${taskId}`,
    household_id: "h1",
    task_id: taskId,
    mode,
    interval_count: count,
    interval_unit: unit,
    weekdays: null,
    day_of_month: null,
    start_date: TODAY,
    end_date: null,
    ended_at: null,
  } as Row<"task_schedules">;
}

const rooms = [
  room("r-keuken", "Keuken", "Gelijkvloers"),
  room("r-bad", "Badkamer"),
];
const tasks = [
  task("t-vaat", "Vaatwasser uitruimen", "r-keuken"),
  task("t-stof", "Stofzuigen", "r-keuken", null),
  task("t-wc", "Toilet schoonmaken", "r-bad"),
];

describe("buildTodayView", () => {
  it("shows overdue work separately and flags it as late", () => {
    const view = buildTodayView({
      today: TODAY,
      occurrences: [occurrence("o1", "t-vaat", "2026-12-01")],
      overdue: [occurrence("o1", "t-vaat", "2026-12-01")],
      tasks,
      rooms,
    });
    expect(view.overdue).toHaveLength(1);
    expect(view.overdue[0]).toMatchObject({
      title: "Vaatwasser uitruimen",
      roomName: "Keuken",
      overdue: true,
    });
    // The same occurrence is not listed twice.
    expect(view.today).toHaveLength(0);
  });

  it("counts completed and remaining tasks for today", () => {
    const view = buildTodayView({
      today: TODAY,
      occurrences: [
        occurrence("o1", "t-vaat", TODAY, "completed"),
        occurrence("o2", "t-stof", TODAY),
        occurrence("o3", "t-wc", TODAY),
      ],
      overdue: [],
      tasks,
      rooms,
    });
    expect(view.todayProgress).toEqual({ done: 1, total: 3 });
    // Sorted by title: Stofzuigen, Toilet schoonmaken, Vaatwasser uitruimen (the completed one).
    expect(view.today.map((i) => i.title)).toEqual([
      "Stofzuigen",
      "Toilet schoonmaken",
      "Vaatwasser uitruimen",
    ]);
    expect(view.today.map((i) => i.completed)).toEqual([false, false, true]);
  });

  it("lists only the next seven days as upcoming", () => {
    const view = buildTodayView({
      today: TODAY,
      occurrences: [
        occurrence("o1", "t-vaat", "2026-12-04"),
        occurrence("o2", "t-stof", "2026-12-10"),
        occurrence("o3", "t-wc", "2026-12-11"),
      ],
      overdue: [],
      tasks,
      rooms,
    });
    expect(view.upcoming.map((i) => i.occurrenceId)).toEqual(["o1", "o2"]);
  });

  it("leaves out occurrences of archived or missing tasks", () => {
    const view = buildTodayView({
      today: TODAY,
      occurrences: [occurrence("o1", "unknown-task", TODAY)],
      overdue: [],
      tasks,
      rooms,
    });
    expect(view.today).toHaveLength(0);
  });

  it("computes the seven-day progress including today", () => {
    const view = buildTodayView({
      today: TODAY,
      occurrences: [
        occurrence("o1", "t-vaat", "2026-11-30", "completed"),
        occurrence("o2", "t-stof", "2026-12-02", "scheduled"),
        occurrence("o3", "t-wc", TODAY, "completed"),
      ],
      overdue: [occurrence("o2", "t-stof", "2026-12-02")],
      tasks,
      rooms,
    });
    expect(view.weekProgress).toEqual({ done: 2, total: 3 });
  });
});

describe("room views", () => {
  it("counts tasks and open work per room", () => {
    const summaries = buildRoomSummaries(rooms, tasks, [
      occurrence("o1", "t-vaat", "2026-12-01"),
    ]);
    expect(summaries.find((s) => s.room.id === "r-keuken")).toMatchObject({
      taskCount: 2,
      openCount: 1,
    });
    expect(summaries.find((s) => s.room.id === "r-bad")).toMatchObject({
      taskCount: 1,
      openCount: 0,
    });
  });

  it("derives task status and the next due date", () => {
    const items = buildRoomTasks({
      today: TODAY,
      tasks: [tasks[0]!, tasks[1]!, tasks[2]!],
      schedules: [schedule("t-vaat", "FIXED", 1, "day")],
      scheduled: [
        occurrence("o-late", "t-vaat", "2026-12-01"),
        occurrence("o-next", "t-vaat", "2026-12-04"),
        occurrence("o-due", "t-stof", TODAY),
      ],
      completedToday: [occurrence("o-wc", "t-wc", TODAY, "completed")],
    });

    const byTask = new Map(items.map((i) => [i.task.id, i]));
    // Overdue is the open one; the next date is the first scheduled date today or later.
    expect(byTask.get("t-vaat")).toMatchObject({
      status: "overdue",
      nextDue: "2026-12-04",
    });
    expect(byTask.get("t-vaat")?.openOccurrence?.id).toBe("o-late");
    expect(byTask.get("t-stof")).toMatchObject({ status: "due" });
    expect(byTask.get("t-wc")).toMatchObject({
      status: "done",
      openOccurrence: null,
    });
  });

  it("marks a task planned when nothing is due yet", () => {
    const items = buildRoomTasks({
      today: TODAY,
      tasks: [tasks[2]!],
      schedules: [],
      scheduled: [occurrence("o-future", "t-wc", "2026-12-08")],
      completedToday: [],
    });
    expect(items[0]).toMatchObject({
      status: "planned",
      nextDue: "2026-12-08",
      schedule: null,
    });
  });
});
