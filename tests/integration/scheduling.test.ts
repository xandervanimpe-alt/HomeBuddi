import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cancelOccurrence,
  completeOccurrence,
  generateOccurrences,
  getActiveSchedule,
  listOccurrences,
  listOverdueOccurrences,
  rescheduleOccurrence,
  setTaskSchedule,
} from "../../src/modules/scheduling";
import { createTask } from "../../src/modules/tasks";
import { closeAdminDb, createUser, type TestUser } from "./support/fixtures";
import { expectError } from "./support/assert";
import {
  dueDatesOf,
  occurrenceOn,
  occurrencesOf,
  schedulesOf,
} from "./support/queries";

/** Wednesday 2 December 2026, 09:00 in Brussels. The clock for every test in this file. */
const NOW = new Date("2026-12-02T09:00:00+01:00");

afterAll(closeAdminDb);

describe("fixed schedules: weekly, multiple weekdays, replacement, and history", () => {
  let alice: TestUser;
  let taskId: string;

  beforeAll(async () => {
    alice = await createUser("Planning Alice");
    taskId = (
      await createTask(alice.client, {
        householdId: alice.householdId,
        title: "Vaatwasser uitruimen",
        category: "routine",
      })
    ).id;
  });

  it("generates Monday, Wednesday and Friday occurrences up to the horizon, exactly once", async () => {
    const first = await setTaskSchedule(
      alice.client,
      {
        taskId,
        mode: "FIXED",
        intervalUnit: "week",
        weekdays: [1, 3, 5],
        startDate: "2026-12-07",
      },
      { now: NOW, horizonDays: 30 },
    );
    expect(first.created).toBe(12);
    expect(first.conflicts).toEqual([]);
    expect(await dueDatesOf(alice.client, taskId)).toEqual([
      "2026-12-07",
      "2026-12-09",
      "2026-12-11",
      "2026-12-14",
      "2026-12-16",
      "2026-12-18",
      "2026-12-21",
      "2026-12-23",
      "2026-12-25",
      "2026-12-28",
      "2026-12-30",
      "2027-01-01",
    ]);

    const again = await generateOccurrences(alice.client, taskId, {
      now: NOW,
      horizonDays: 30,
    });
    expect(again.created).toBe(0);
    expect(await dueDatesOf(alice.client, taskId)).toHaveLength(12);
  });

  it("completing an occurrence is retry-safe and records the household date", async () => {
    const occ = await occurrenceOn(alice.client, taskId, "2026-12-07");
    const first = await completeOccurrence(
      alice.client,
      {
        occurrenceId: occ.id,
        minutesSpent: 20,
        notes: "Goed",
        completedAt: "2026-12-07T09:30:00+01:00",
      },
      { now: NOW },
    );
    const second = await completeOccurrence(
      alice.client,
      { occurrenceId: occ.id },
      { now: NOW },
    );
    expect(second).toBe(first);

    const { data } = await alice.client
      .from("task_completions")
      .select("completed_on, minutes_spent")
      .eq("id", first)
      .single();
    expect(data).toEqual({ completed_on: "2026-12-07", minutes_spent: 20 });
    expect(
      (await occurrenceOn(alice.client, taskId, "2026-12-07")).status,
    ).toBe("completed");
  });

  it("replacing the schedule ends the old one, keeps its occurrences, and reports the dates it cannot take", async () => {
    const before = await getActiveSchedule(alice.client, taskId);
    const countBefore = (await dueDatesOf(alice.client, taskId)).length;
    const result = await setTaskSchedule(
      alice.client,
      {
        taskId,
        mode: "FIXED",
        intervalUnit: "week",
        intervalCount: 2,
        weekdays: [1],
        startDate: "2026-12-07",
      },
      { now: NOW, horizonDays: 30 },
    );

    // 7 Dec is occupied by the completed occurrence of the old schedule; 21 Dec by its open occurrence.
    // Both are reported as conflicts for the user to decide on. Nothing is silently duplicated or overwritten.
    expect(result.conflicts.map((c) => c.dueDate)).toEqual([
      "2026-12-07",
      "2026-12-21",
    ]);
    expect(result.created).toBe(0);

    const schedules = await schedulesOf(alice.client, taskId);
    expect(schedules).toHaveLength(2);
    expect(schedules.find((s) => s.id === before?.id)?.ended_at).not.toBeNull();
    expect(
      schedules.filter((s) => s.ended_at === null).map((s) => s.interval_count),
    ).toEqual([2]);
    // Nothing new was written and nothing was removed: the old occurrences are all still there.
    expect(await dueDatesOf(alice.client, taskId)).toHaveLength(countBefore);
  });

  it("rescheduling keeps the original row as history and refuses an occupied date", async () => {
    const occ9 = await occurrenceOn(alice.client, taskId, "2026-12-09");
    const newId = await rescheduleOccurrence(alice.client, {
      occurrenceId: occ9.id,
      newDueDate: "2026-12-10",
    });

    const old = (await occurrencesOf(alice.client, taskId)).find(
      (o) => o.id === occ9.id,
    );
    expect(old?.status).toBe("rescheduled");

    const replacement = (await occurrencesOf(alice.client, taskId)).find(
      (o) => o.id === newId,
    );
    expect(replacement).toMatchObject({
      due_date: "2026-12-10",
      original_due_date: "2026-12-09",
      rescheduled_from_id: occ9.id,
    });

    const occ11 = await occurrenceOn(alice.client, taskId, "2026-12-11");
    await expectError(
      rescheduleOccurrence(alice.client, {
        occurrenceId: occ11.id,
        newDueDate: "2026-12-14",
      }),
      "CONFLICT",
    );
  });

  it("regenerating never recreates a date that was rescheduled away from", async () => {
    const again = await generateOccurrences(alice.client, taskId, {
      now: NOW,
      horizonDays: 30,
    });
    expect(again.created).toBe(0);
    const on9 = (await occurrencesOf(alice.client, taskId)).filter(
      (o) => o.due_date === "2026-12-09",
    );
    expect(on9.map((o) => o.status)).toEqual(["rescheduled"]);
  });

  it("a rescheduled occurrence cannot be completed", async () => {
    const occ9 = await occurrenceOn(alice.client, taskId, "2026-12-09");
    await expectError(
      completeOccurrence(alice.client, { occurrenceId: occ9.id }, { now: NOW }),
      "INVALID_STATE",
    );
  });

  it("cancelling keeps the date from coming back", async () => {
    const occ21 = await occurrenceOn(alice.client, taskId, "2026-12-21");
    await cancelOccurrence(alice.client, occ21.id, { now: NOW });
    const again = await generateOccurrences(alice.client, taskId, {
      now: NOW,
      horizonDays: 30,
    });
    expect(again.created).toBe(0);
    expect(
      (await occurrencesOf(alice.client, taskId))
        .filter((o) => o.due_date === "2026-12-21")
        .map((o) => o.status),
    ).toEqual(["cancelled"]);
  });

  it("an invalid rule is rejected and nothing is written", async () => {
    const schedulesBefore = (await schedulesOf(alice.client, taskId)).length;
    await expectError(
      setTaskSchedule(
        alice.client,
        {
          taskId,
          mode: "FIXED",
          intervalUnit: "month",
          weekdays: [1],
          startDate: "2026-12-07",
        },
        { now: NOW },
      ),
      "VALIDATION",
    );
    expect((await schedulesOf(alice.client, taskId)).length).toBe(
      schedulesBefore,
    );
  });

  it("another household cannot change the schedule or complete its occurrences", async () => {
    const bob = await createUser("Planning Bob");
    await expectError(
      setTaskSchedule(
        bob.client,
        { taskId, mode: "FIXED", intervalUnit: "day", startDate: "2026-12-07" },
        { now: NOW },
      ),
      "NOT_FOUND",
    );
    const occ = await occurrenceOn(alice.client, taskId, "2026-12-14");
    await expectError(
      completeOccurrence(bob.client, { occurrenceId: occ.id }, { now: NOW }),
      "NOT_FOUND",
    );
  });

  it("a schedule that starts beyond the horizon creates nothing yet", async () => {
    const t = (
      await createTask(alice.client, {
        householdId: alice.householdId,
        title: "Later",
        category: "routine",
      })
    ).id;
    const result = await setTaskSchedule(
      alice.client,
      {
        taskId: t,
        mode: "FIXED",
        intervalUnit: "year",
        startDate: "2028-06-01",
      },
      { now: NOW, horizonDays: 30 },
    );
    expect(result.created).toBe(0);
    expect(await dueDatesOf(alice.client, t)).toEqual([]);
  });
});

describe("after-completion schedules with a delayed completion", () => {
  let alice: TestUser;
  let taskId: string;

  beforeAll(async () => {
    alice = await createUser("Delay Alice");
    taskId = (
      await createTask(alice.client, {
        householdId: alice.householdId,
        title: "Filter wasmachine",
        category: "maintenance",
      })
    ).id;
  });

  it("creates the first occurrence on the start date, which is already overdue", async () => {
    const result = await setTaskSchedule(
      alice.client,
      {
        taskId,
        mode: "AFTER_COMPLETION",
        intervalUnit: "month",
        intervalCount: 3,
        startDate: "2026-01-10",
      },
      { now: NOW, horizonDays: 30 },
    );
    expect(result.created).toBe(1);
    const overdue = (
      await listOverdueOccurrences(alice.client, alice.householdId, {
        now: NOW,
      })
    ).filter((o) => o.task_id === taskId);
    expect(overdue.map((o) => o.due_date)).toEqual(["2026-01-10"]);
  });

  it("a completion 41 days late schedules the next occurrence from the completion date, not the planned one", async () => {
    const occ = await occurrenceOn(alice.client, taskId, "2026-01-10");
    await completeOccurrence(
      alice.client,
      { occurrenceId: occ.id, completedAt: "2026-02-20T09:00:00+01:00" },
      { now: NOW },
    );

    expect(await dueDatesOf(alice.client, taskId)).toEqual([
      "2026-01-10",
      "2026-05-20",
    ]);
    const open = (
      await listOccurrences(alice.client, alice.householdId, {
        taskId,
        status: "scheduled",
      })
    ).map((o) => o.due_date);
    expect(open).toEqual(["2026-05-20"]);
  });

  it("completing again and regenerating create nothing extra", async () => {
    const occ = await occurrenceOn(alice.client, taskId, "2026-01-10");
    const again = await completeOccurrence(
      alice.client,
      { occurrenceId: occ.id, completedAt: "2026-02-20T09:00:00+01:00" },
      { now: NOW },
    );
    expect(again).toBeTypeOf("string");
    const regen = await generateOccurrences(alice.client, taskId, { now: NOW });
    expect(regen.created).toBe(0);
    expect(await dueDatesOf(alice.client, taskId)).toEqual([
      "2026-01-10",
      "2026-05-20",
    ]);
  });
});

describe("daylight saving time", () => {
  it("a daily task has one occurrence per day across the spring change, and a late-evening completion is dated in Brussels", async () => {
    const alice = await createUser("DST Alice");
    const taskId = (
      await createTask(alice.client, {
        householdId: alice.householdId,
        title: "Lichten nakijken",
        category: "routine",
      })
    ).id;
    const result = await setTaskSchedule(
      alice.client,
      { taskId, mode: "FIXED", intervalUnit: "day", startDate: "2026-03-27" },
      { now: new Date("2026-03-27T12:00:00+01:00"), horizonDays: 4 },
    );
    expect(result.created).toBe(5);
    expect(await dueDatesOf(alice.client, taskId)).toEqual([
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
      "2026-03-31",
    ]);

    // 23:30 UTC on 28 March is 00:30 on 29 March in Brussels.
    const occ = await occurrenceOn(alice.client, taskId, "2026-03-28");
    const completionId = await completeOccurrence(
      alice.client,
      { occurrenceId: occ.id, completedAt: "2026-03-28T23:30:00Z" },
      { now: new Date("2026-03-28T23:31:00Z") },
    );
    const { data } = await alice.client
      .from("task_completions")
      .select("completed_on")
      .eq("id", completionId)
      .single();
    expect(data?.completed_on).toBe("2026-03-29");
  });
});
