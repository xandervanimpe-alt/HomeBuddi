import { describe, expect, it } from "vitest";
import {
  parseSchedule,
  occurrencesBetween,
  nextFixedOccurrence,
  upcomingOccurrences,
  nextDueAfterCompletion,
} from "../../src/modules/scheduling";

const fixed = (input: Record<string, unknown>) =>
  parseSchedule({ mode: "FIXED", intervalCount: 1, ...input });

const after = (input: Record<string, unknown>) =>
  parseSchedule({ mode: "AFTER_COMPLETION", intervalCount: 1, ...input });

describe("weekly fixed tasks", () => {
  it("repeats every Monday from the start date", () => {
    // 2026-12-07 is a Monday
    const s = fixed({ intervalUnit: "week", startDate: "2026-12-07" });
    expect(occurrencesBetween(s, "2026-12-01", "2027-01-10")).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
      "2027-01-04",
    ]);
  });

  it("never produces dates before the start date, even in the start week", () => {
    // start on Wednesday 2026-12-02 with Mon/Wed/Fri: the Monday of that week is before the start
    const s = fixed({
      intervalUnit: "week",
      weekdays: [1, 3, 5],
      startDate: "2026-12-02",
    });
    expect(occurrencesBetween(s, "2026-11-20", "2026-12-12")).toEqual([
      "2026-12-02",
      "2026-12-04",
      "2026-12-07",
      "2026-12-09",
      "2026-12-11",
    ]);
  });

  it("stops at the end date", () => {
    const s = fixed({
      intervalUnit: "week",
      startDate: "2026-12-07",
      endDate: "2026-12-21",
    });
    expect(occurrencesBetween(s, "2026-12-01", "2027-02-01")).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
    ]);
    expect(nextFixedOccurrence(s, "2026-12-21")).toBeNull();
  });
});

describe("multiple fixed weekdays", () => {
  it("produces Monday, Wednesday and Friday in order", () => {
    const s = fixed({
      intervalUnit: "week",
      weekdays: [5, 1, 3],
      startDate: "2026-12-07",
    });
    expect(occurrencesBetween(s, "2026-12-01", "2026-12-13")).toEqual([
      "2026-12-07",
      "2026-12-09",
      "2026-12-11",
    ]);
  });

  it("keeps the same weekdays across month and year boundaries", () => {
    const s = fixed({
      intervalUnit: "week",
      weekdays: [2, 4],
      startDate: "2026-12-29",
    });
    // 2026-12-29 is a Tuesday; 2027-01-01 is a Friday, so Thursdays are 2026-12-31 and 2027-01-07
    expect(occurrencesBetween(s, "2026-12-28", "2027-01-08")).toEqual([
      "2026-12-29",
      "2026-12-31",
      "2027-01-05",
      "2027-01-07",
    ]);
  });
});

describe("biweekly tasks", () => {
  it("repeats every two weeks", () => {
    const s = fixed({
      intervalUnit: "week",
      intervalCount: 2,
      startDate: "2026-12-07",
    });
    expect(occurrencesBetween(s, "2026-12-01", "2027-01-31")).toEqual([
      "2026-12-07",
      "2026-12-21",
      "2027-01-04",
      "2027-01-18",
    ]);
  });

  it("applies the two-week rhythm to every chosen weekday", () => {
    // Mon + Thu, every 2 weeks, starting Monday 2026-12-07.
    // Weeks 0 and 2 are active, weeks 1 and 3 are skipped.
    const s = fixed({
      intervalUnit: "week",
      intervalCount: 2,
      weekdays: [1, 4],
      startDate: "2026-12-07",
    });
    expect(occurrencesBetween(s, "2026-12-01", "2026-12-31")).toEqual([
      "2026-12-07",
      "2026-12-10",
      "2026-12-21",
      "2026-12-24",
    ]);
  });
});

describe("monthly tasks", () => {
  it("repeats on the chosen day of each month", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 15,
      startDate: "2026-01-15",
    });
    expect(occurrencesBetween(s, "2026-01-01", "2026-04-30")).toEqual([
      "2026-01-15",
      "2026-02-15",
      "2026-03-15",
      "2026-04-15",
    ]);
  });

  it("uses the start date day when no day of month is given", () => {
    const s = fixed({ intervalUnit: "month", startDate: "2026-01-10" });
    expect(occurrencesBetween(s, "2026-01-01", "2026-03-31")).toEqual([
      "2026-01-10",
      "2026-02-10",
      "2026-03-10",
    ]);
  });
});

describe("interval-based tasks", () => {
  it("repeats every N days", () => {
    const s = fixed({
      intervalUnit: "day",
      intervalCount: 5,
      startDate: "2026-12-01",
    });
    expect(occurrencesBetween(s, "2026-12-01", "2026-12-16")).toEqual([
      "2026-12-01",
      "2026-12-06",
      "2026-12-11",
      "2026-12-16",
    ]);
  });

  it("repeats every three months", () => {
    const s = fixed({
      intervalUnit: "month",
      intervalCount: 3,
      startDate: "2026-01-10",
    });
    expect(occurrencesBetween(s, "2026-01-01", "2026-12-31")).toEqual([
      "2026-01-10",
      "2026-04-10",
      "2026-07-10",
      "2026-10-10",
    ]);
  });

  it("repeats every six months across a year boundary", () => {
    const s = fixed({
      intervalUnit: "month",
      intervalCount: 6,
      startDate: "2026-01-10",
    });
    expect(occurrencesBetween(s, "2026-01-01", "2027-12-31")).toEqual([
      "2026-01-10",
      "2026-07-10",
      "2027-01-10",
      "2027-07-10",
    ]);
  });

  it("repeats yearly", () => {
    const s = fixed({ intervalUnit: "year", startDate: "2026-03-15" });
    expect(occurrencesBetween(s, "2026-01-01", "2029-12-31")).toEqual([
      "2026-03-15",
      "2027-03-15",
      "2028-03-15",
      "2029-03-15",
    ]);
  });

  it("supports a custom multi-year interval", () => {
    const s = fixed({
      intervalUnit: "year",
      intervalCount: 2,
      startDate: "2026-03-15",
    });
    expect(occurrencesBetween(s, "2026-01-01", "2031-12-31")).toEqual([
      "2026-03-15",
      "2028-03-15",
      "2030-03-15",
    ]);
  });
});

describe("month-end calculations", () => {
  it("day 31 clamps to the last day of shorter months", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 31,
      startDate: "2026-01-31",
    });
    expect(occurrencesBetween(s, "2026-01-01", "2026-06-30")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
      "2026-06-30",
    ]);
  });

  it("does not drift: day 31 returns to the 31st in the next long month", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 31,
      startDate: "2026-01-31",
    });
    expect(occurrencesBetween(s, "2026-03-01", "2026-03-31")).toEqual([
      "2026-03-31",
    ]);
  });

  it("day 30 in February uses the last day of the month", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 30,
      startDate: "2028-01-30",
    });
    expect(occurrencesBetween(s, "2028-02-01", "2028-03-31")).toEqual([
      "2028-02-29",
      "2028-03-30",
    ]);
  });
});

describe("leap years", () => {
  it("a yearly task on 29 February lands on 28 February in non-leap years", () => {
    const s = fixed({ intervalUnit: "year", startDate: "2028-02-29" });
    expect(occurrencesBetween(s, "2028-01-01", "2032-12-31")).toEqual([
      "2028-02-29",
      "2029-02-28",
      "2030-02-28",
      "2031-02-28",
      "2032-02-29",
    ]);
  });

  it("a monthly task on day 29 falls on 28 February in 2027 and 29 February in 2028", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 29,
      startDate: "2027-01-29",
    });
    expect(occurrencesBetween(s, "2027-02-01", "2027-03-31")).toEqual([
      "2027-02-28",
      "2027-03-29",
    ]);
    expect(occurrencesBetween(s, "2028-02-01", "2028-02-29")).toEqual([
      "2028-02-29",
    ]);
  });
});

describe("daylight saving time (fixed dates stay on the same calendar day)", () => {
  it("a daily task has exactly one occurrence per day across the spring change (29 March 2026)", () => {
    const s = fixed({ intervalUnit: "day", startDate: "2026-03-27" });
    expect(occurrencesBetween(s, "2026-03-27", "2026-03-31")).toEqual([
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
      "2026-03-31",
    ]);
  });

  it("a daily task has exactly one occurrence per day across the autumn change (25 October 2026)", () => {
    const s = fixed({ intervalUnit: "day", startDate: "2026-10-23" });
    expect(occurrencesBetween(s, "2026-10-23", "2026-10-27")).toEqual([
      "2026-10-23",
      "2026-10-24",
      "2026-10-25",
      "2026-10-26",
      "2026-10-27",
    ]);
  });
});

describe("AFTER_COMPLETION recurrence", () => {
  it("counts from the actual completion date, not the planned one", () => {
    // Every 3 months. Planned 2026-01-10, completed late on 2026-02-20 -> next is 2026-05-20, not 2026-04-10.
    const s = after({
      intervalUnit: "month",
      intervalCount: 3,
      startDate: "2026-01-10",
    });
    expect(nextDueAfterCompletion(s, "2026-02-20")).toBe("2026-05-20");
  });

  it("weekly after completion", () => {
    const s = after({ intervalUnit: "week", startDate: "2026-12-07" });
    expect(nextDueAfterCompletion(s, "2026-12-10")).toBe("2026-12-17");
  });

  it("every two weeks after completion", () => {
    const s = after({
      intervalUnit: "week",
      intervalCount: 2,
      startDate: "2026-12-07",
    });
    expect(nextDueAfterCompletion(s, "2026-12-08")).toBe("2026-12-22");
  });

  it("clamps a month-end completion to the end of the next month", () => {
    const s = after({ intervalUnit: "month", startDate: "2027-01-31" });
    expect(nextDueAfterCompletion(s, "2027-01-31")).toBe("2027-02-28");
  });

  it("a yearly task completed on 29 February lands on 28 February", () => {
    const s = after({ intervalUnit: "year", startDate: "2028-02-29" });
    expect(nextDueAfterCompletion(s, "2028-02-29")).toBe("2029-02-28");
  });

  it("returns null when the next due date is after the end date", () => {
    const s = after({
      intervalUnit: "week",
      startDate: "2026-12-07",
      endDate: "2026-12-31",
    });
    expect(nextDueAfterCompletion(s, "2026-12-28")).toBeNull();
    expect(nextDueAfterCompletion(s, "2026-12-24")).toBe("2026-12-31");
  });

  it("refuses to produce fixed dates", () => {
    const s = after({ intervalUnit: "week", startDate: "2026-12-07" });
    expect(() => occurrencesBetween(s, "2026-12-01", "2026-12-31")).toThrow(
      /no fixed dates/,
    );
  });
});

describe("next and upcoming occurrences", () => {
  it("finds the next occurrence strictly after a date", () => {
    const s = fixed({
      intervalUnit: "week",
      weekdays: [1, 3],
      startDate: "2026-12-07",
    });
    expect(nextFixedOccurrence(s, "2026-12-07")).toBe("2026-12-09");
    expect(nextFixedOccurrence(s, "2026-12-09")).toBe("2026-12-14");
  });

  it("finds a far-away yearly occurrence", () => {
    const s = fixed({
      intervalUnit: "year",
      intervalCount: 10,
      startDate: "2026-06-01",
    });
    expect(nextFixedOccurrence(s, "2027-01-01")).toBe("2036-06-01");
  });

  it("returns the requested number of upcoming occurrences", () => {
    const s = fixed({
      intervalUnit: "month",
      dayOfMonth: 1,
      startDate: "2026-01-01",
    });
    expect(upcomingOccurrences(s, "2026-12-02", 3)).toEqual([
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
    ]);
  });
});
