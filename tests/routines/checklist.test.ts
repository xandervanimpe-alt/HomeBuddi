import { describe, expect, it } from "vitest";
import {
  activeSteps,
  checklistProgress,
  nextDueAfterCompletion,
  routineIntervalDays,
  tickedStepIds,
  type StepRecord,
} from "../../src/modules/routines/checklist";

const step = (id: string, position: number, archived = false): StepRecord => ({
  id,
  position,
  archivedAt: archived ? "2026-12-01T00:00:00Z" : null,
});

const eight = Array.from({ length: 8 }, (_, i) => step(`s${i + 1}`, i));

describe("routineIntervalDays", () => {
  it("daily is every day, two-weekly is every 14 days", () => {
    expect(routineIntervalDays("daily")).toBe(1);
    expect(routineIntervalDays("biweekly")).toBe(14);
  });
});

describe("nextDueAfterCompletion (completion-based recurrence)", () => {
  it("counts from the actual completion date, as in the spec examples", () => {
    expect(nextDueAfterCompletion("2026-12-03", "biweekly")).toBe("2026-12-17");
    expect(nextDueAfterCompletion("2026-12-20", "biweekly")).toBe("2027-01-03");
  });

  it("daily routines are due the next day", () => {
    expect(nextDueAfterCompletion("2026-12-31", "daily")).toBe("2027-01-01");
  });
});

describe("activeSteps", () => {
  it("leaves out archived steps and sorts by position", () => {
    const steps = [step("b", 2), step("gone", 1, true), step("a", 0)];
    expect(activeSteps(steps).map((s) => s.id)).toEqual(["a", "b"]);
  });
});

describe("tickedStepIds", () => {
  it("daily: only ticks from today count, so the list resets on the next day", () => {
    const ticks = [
      { stepId: "s1", completedOn: "2026-12-02" },
      { stepId: "s2", completedOn: "2026-12-03" },
    ];
    expect([...tickedStepIds(ticks, "daily", "2026-12-03", null)]).toEqual([
      "s2",
    ]);
    expect([...tickedStepIds(ticks, "daily", "2026-12-04", null)]).toEqual([]);
  });

  it("biweekly: only ticks after the last completed cycle count", () => {
    const ticks = [
      { stepId: "s1", completedOn: "2026-12-03" },
      { stepId: "s2", completedOn: "2026-12-10" },
    ];
    expect([
      ...tickedStepIds(ticks, "biweekly", "2026-12-12", "2026-12-03"),
    ]).toEqual(["s2"]);
  });

  it("biweekly without any completion: every tick counts", () => {
    const ticks = [{ stepId: "s1", completedOn: "2026-12-01" }];
    expect([...tickedStepIds(ticks, "biweekly", "2026-12-03", null)]).toEqual([
      "s1",
    ]);
  });
});

describe("checklistProgress", () => {
  it("reports progress such as 4 of 8", () => {
    const ticked = new Set(["s1", "s2", "s3", "s4"]);
    expect(checklistProgress(eight, ticked)).toEqual({
      done: 4,
      total: 8,
      complete: false,
    });
  });

  it("is complete only when every active step is ticked", () => {
    const ticked = new Set(eight.map((s) => s.id));
    expect(checklistProgress(eight, ticked)).toEqual({
      done: 8,
      total: 8,
      complete: true,
    });
  });

  it("ignores archived steps in the total", () => {
    const steps = [step("a", 0), step("b", 1), step("old", 2, true)];
    expect(checklistProgress(steps, new Set(["a", "b"]))).toEqual({
      done: 2,
      total: 2,
      complete: true,
    });
  });

  it("a checklist without active steps is never complete", () => {
    expect(checklistProgress([], new Set())).toEqual({
      done: 0,
      total: 0,
      complete: false,
    });
  });
});
