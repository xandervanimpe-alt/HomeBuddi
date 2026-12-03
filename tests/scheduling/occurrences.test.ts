import { describe, expect, it } from "vitest";
import {
  parseSchedule,
  planFixedGeneration,
  planCompletion,
  planReschedule,
  overdueOccurrences,
  todayIn,
  localDateOf,
  type OccurrenceRecord,
} from "../../src/modules/scheduling";

const SCHEDULE_ID = "sched-1";
const weekly = parseSchedule({
  mode: "FIXED",
  intervalCount: 1,
  intervalUnit: "week",
  weekdays: [1],
  startDate: "2026-12-07",
});
const after3Months = parseSchedule({
  mode: "AFTER_COMPLETION",
  intervalCount: 3,
  intervalUnit: "month",
  startDate: "2026-01-10",
});

const occ = (
  id: string,
  due: string,
  status: OccurrenceRecord["status"],
  origin = due,
  scheduleId: string | null = SCHEDULE_ID,
): OccurrenceRecord => ({
  id,
  scheduleId,
  originalDueDate: origin,
  dueDate: due,
  status,
});

describe("duplicate occurrence prevention", () => {
  const window = { from: "2026-12-01", to: "2026-12-31" };

  it("creates every missing occurrence on an empty task", () => {
    const plan = planFixedGeneration(weekly, SCHEDULE_ID, [], window);
    expect(plan.toCreate.map((p) => p.dueDate)).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(plan.conflicts).toEqual([]);
  });

  it("does not generate a date that already exists in any status", () => {
    const existing = [
      occ("a", "2026-12-07", "completed"),
      occ("b", "2026-12-15", "rescheduled", "2026-12-14"), // moved from the 14th
      occ("c", "2026-12-21", "cancelled"), // removed by the user
    ];
    const plan = planFixedGeneration(weekly, SCHEDULE_ID, existing, window);
    expect(plan.toCreate.map((p) => p.dueDate)).toEqual(["2026-12-28"]);
  });

  it("is idempotent: a second run over the first run result creates nothing", () => {
    const first = planFixedGeneration(weekly, SCHEDULE_ID, [], window);
    const rows = first.toCreate.map((p, i) =>
      occ(`n${i}`, p.dueDate, "scheduled", p.originalDueDate),
    );
    expect(
      planFixedGeneration(weekly, SCHEDULE_ID, rows, window).toCreate,
    ).toEqual([]);
  });

  it("reports a conflict instead of creating a second occurrence on an occupied date", () => {
    const manual = occ("m", "2026-12-28", "scheduled", "2026-12-28", null);
    const plan = planFixedGeneration(weekly, SCHEDULE_ID, [manual], window);
    expect(plan.toCreate.map((p) => p.dueDate)).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
    ]);
    expect(plan.conflicts.map((p) => p.dueDate)).toEqual(["2026-12-28"]);
  });

  it("a rescheduled row does not block its old date for another task occurrence", () => {
    // 2026-12-14 was moved to 2026-12-15. The old date is free again for an ad-hoc occurrence.
    const rows = [occ("b", "2026-12-15", "rescheduled", "2026-12-14")];
    const plan = planFixedGeneration(weekly, SCHEDULE_ID, rows, window);
    expect(plan.conflicts).toEqual([]);
  });

  it("a date cancelled under an old schedule is not generated again under a replacement schedule", () => {
    const replacement = parseSchedule({
      mode: "FIXED",
      intervalCount: 2,
      intervalUnit: "week",
      weekdays: [1],
      startDate: "2026-12-07",
    });
    const rows = [
      occ("x", "2026-12-21", "cancelled", "2026-12-21", "old-schedule"),
    ];
    const plan = planFixedGeneration(replacement, "new-schedule", rows, window);
    expect(plan.toCreate.map((p) => p.dueDate)).not.toContain("2026-12-21");
    expect(plan.conflicts.map((p) => p.dueDate)).not.toContain("2026-12-21");
  });

  it("a date moved away from under an old schedule is not regenerated under a replacement schedule", () => {
    const replacement = parseSchedule({
      mode: "FIXED",
      intervalCount: 1,
      intervalUnit: "week",
      weekdays: [1],
      startDate: "2026-12-07",
    });
    const rows = [
      occ("y", "2026-12-14", "rescheduled", "2026-12-14", "old-schedule"),
    ];
    const plan = planFixedGeneration(replacement, "new-schedule", rows, window);
    expect(plan.toCreate.map((p) => p.dueDate)).not.toContain("2026-12-14");
  });

  it("refuses to plan fixed generation for an after-completion schedule", () => {
    expect(() =>
      planFixedGeneration(after3Months, SCHEDULE_ID, [], window),
    ).toThrow(/only applies to FIXED/);
  });
});

describe("completion", () => {
  const tz = "Europe/Brussels";

  it("records the household-local completion date and marks no next date for a fixed schedule", () => {
    const plan = planCompletion({
      schedule: weekly,
      occurrence: occ("a", "2026-12-07", "scheduled"),
      completedAt: "2026-12-07T09:00:00+01:00",
      timezone: tz,
    });
    expect(plan).toEqual({
      alreadyCompleted: false,
      completedOn: "2026-12-07",
      nextDueDate: null,
    });
  });

  it("is idempotent: completing a completed occurrence reports it, does not fail", () => {
    const plan = planCompletion({
      schedule: weekly,
      occurrence: occ("a", "2026-12-07", "completed"),
      completedAt: "2026-12-08T09:00:00Z",
      timezone: tz,
    });
    expect(plan.alreadyCompleted).toBe(true);
    expect(plan.completedOn).toBeUndefined();
  });

  it("uses the Brussels date for a completion that is still the previous day in UTC", () => {
    // 2026-03-28 23:30 UTC is 2026-03-29 00:30 in Brussels (daylight saving starts on 29 March)
    expect(localDateOf("2026-03-28T23:30:00Z", tz)).toBe("2026-03-29");
    const plan = planCompletion({
      schedule: null,
      occurrence: occ("a", "2026-03-29", "scheduled", "2026-03-29", null),
      completedAt: "2026-03-28T23:30:00Z",
      timezone: tz,
    });
    expect(plan.completedOn).toBe("2026-03-29");
  });

  it("handles the autumn change: 2026-10-24 23:30 UTC is 2026-10-25 in Brussels", () => {
    expect(localDateOf("2026-10-24T23:30:00Z", tz)).toBe("2026-10-25");
  });

  it("a delayed completion of an after-completion task counts from the actual completion date", () => {
    const plan = planCompletion({
      schedule: after3Months,
      occurrence: occ("a", "2026-01-10", "scheduled", "2026-01-10"),
      completedAt: "2026-02-20T09:00:00+01:00",
      timezone: tz,
    });
    expect(plan.completedOn).toBe("2026-02-20");
    expect(plan.nextDueDate).toBe("2026-05-20");
  });

  it("a delayed completion of a fixed task does not move the calendar", () => {
    // Monday task completed on Wednesday. The next Monday stays on the calendar.
    const plan = planCompletion({
      schedule: weekly,
      occurrence: occ("a", "2026-12-07", "scheduled"),
      completedAt: "2026-12-09T20:00:00+01:00",
      timezone: tz,
    });
    expect(plan.nextDueDate).toBeNull();
    const later = planFixedGeneration(
      weekly,
      SCHEDULE_ID,
      [occ("a", "2026-12-07", "completed")],
      { from: "2026-12-08", to: "2026-12-14" },
    );
    expect(later.toCreate.map((p) => p.dueDate)).toEqual(["2026-12-14"]);
  });

  it("refuses to complete a rescheduled, skipped or cancelled occurrence", () => {
    for (const status of ["rescheduled", "skipped", "cancelled"] as const) {
      expect(() =>
        planCompletion({
          schedule: weekly,
          occurrence: occ("a", "2026-12-07", status),
          completedAt: "2026-12-07T09:00:00Z",
          timezone: tz,
        }),
      ).toThrow(/cannot be completed/);
    }
  });
});

describe("rescheduling keeps history", () => {
  it("marks the old row rescheduled and points the new row back to it", () => {
    const plan = planReschedule(
      occ("a", "2026-12-14", "scheduled"),
      "2026-12-15",
    );
    expect(plan.noop).toBe(false);
    expect(plan.replaced).toEqual({ id: "a", status: "rescheduled" });
    expect(plan.replacement).toEqual({
      originalDueDate: "2026-12-14",
      dueDate: "2026-12-15",
      rescheduledFromId: "a",
    });
  });

  it("keeps the original date on the replacement so it is not generated twice", () => {
    const rows = [
      occ("a", "2026-12-14", "rescheduled"),
      occ("b", "2026-12-15", "scheduled", "2026-12-14"),
    ];
    const plan = planFixedGeneration(weekly, SCHEDULE_ID, rows, {
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(plan.toCreate.map((p) => p.dueDate)).not.toContain("2026-12-14");
  });

  it("moving to the same date is a no-op", () => {
    expect(
      planReschedule(occ("a", "2026-12-14", "scheduled"), "2026-12-14"),
    ).toEqual({ noop: true });
  });

  it("refuses to reschedule a completed or already rescheduled occurrence", () => {
    expect(() =>
      planReschedule(occ("a", "2026-12-14", "completed"), "2026-12-15"),
    ).toThrow(/cannot be rescheduled/);
    expect(() =>
      planReschedule(occ("a", "2026-12-14", "rescheduled"), "2026-12-15"),
    ).toThrow(/cannot be rescheduled/);
  });
});

describe("overdue occurrences in the household timezone", () => {
  const list = [
    occ("1", "2026-12-01", "scheduled"),
    occ("2", "2026-12-02", "completed"),
    occ("3", "2026-12-03", "scheduled"),
    occ("4", "2026-12-10", "scheduled"),
    occ("5", "2026-11-30", "rescheduled"),
  ];

  it("only scheduled occurrences before today are overdue", () => {
    expect(overdueOccurrences(list, "2026-12-03").map((o) => o.id)).toEqual([
      "1",
    ]);
  });

  it('"today" is the Brussels date, not the UTC date', () => {
    // 2026-12-02 23:30 UTC is already 2026-12-03 in Brussels, so 2026-12-02 is not "today"
    expect(todayIn("Europe/Brussels", new Date("2026-12-02T23:30:00Z"))).toBe(
      "2026-12-03",
    );
    expect(todayIn("UTC", new Date("2026-12-02T23:30:00Z"))).toBe("2026-12-02");
  });
});
