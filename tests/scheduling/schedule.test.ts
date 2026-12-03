import { describe, expect, it } from "vitest";
import { parseSchedule } from "../../src/modules/scheduling";

const base = {
  mode: "FIXED",
  intervalCount: 1,
  intervalUnit: "week",
  startDate: "2026-12-07",
};

describe("schedule validation mirrors the database constraints", () => {
  it("accepts a valid multi-day weekly rule", () => {
    expect(() => parseSchedule({ ...base, weekdays: [1, 3, 5] })).not.toThrow();
  });

  it.each([
    ["weekdays with a monthly unit", { intervalUnit: "month", weekdays: [1] }],
    ["duplicate weekdays", { weekdays: [1, 1] }],
    ["empty weekday list", { weekdays: [] }],
    ["weekday outside 1..7", { weekdays: [8] }],
    ["day of month with a weekly unit", { dayOfMonth: 5 }],
    [
      "after-completion with weekdays",
      { mode: "AFTER_COMPLETION", weekdays: [1] },
    ],
    ["end date before start date", { endDate: "2026-12-01" }],
    ["interval of zero", { intervalCount: 0 }],
    ["impossible calendar date", { startDate: "2026-02-30" }],
    ["date in the wrong format", { startDate: "07-12-2026" }],
  ])("rejects %s", (_label, override) => {
    expect(() => parseSchedule({ ...base, ...override })).toThrow();
  });

  it("accepts a monthly rule on day 31 and a yearly rule on 29 February", () => {
    expect(() =>
      parseSchedule({ ...base, intervalUnit: "month", dayOfMonth: 31 }),
    ).not.toThrow();
    expect(() =>
      parseSchedule({ ...base, intervalUnit: "year", startDate: "2028-02-29" }),
    ).not.toThrow();
  });
});
