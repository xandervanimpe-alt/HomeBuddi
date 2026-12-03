import { describe, expect, it } from "vitest";
import {
  choiceFromSchedule,
  describeFrequency,
  toScheduleInput,
} from "../../src/lib/frequency";
import { parseSchedule } from "../../src/modules/scheduling/schedule";

// 2026-12-03 is a Thursday (ISO weekday 4).
const START = "2026-12-03";

describe("toScheduleInput", () => {
  it("returns no rule when the task does not repeat", () => {
    expect(
      toScheduleInput(
        { mode: "none", intervalCount: 1, intervalUnit: "week" },
        START,
      ),
    ).toBeNull();
  });

  it("sets the weekday for a weekly fixed schedule", () => {
    const rule = toScheduleInput(
      { mode: "fixed", intervalCount: 1, intervalUnit: "week" },
      START,
    );
    expect(rule).toMatchObject({
      mode: "FIXED",
      weekdays: [4],
      dayOfMonth: null,
    });
  });

  it("sets the day of month for a monthly fixed schedule", () => {
    const rule = toScheduleInput(
      { mode: "fixed", intervalCount: 1, intervalUnit: "month" },
      START,
    );
    expect(rule).toMatchObject({
      mode: "FIXED",
      weekdays: null,
      dayOfMonth: 3,
    });
  });

  it("keeps calendar fields out of after-completion rules", () => {
    const rule = toScheduleInput(
      { mode: "after", intervalCount: 2, intervalUnit: "week" },
      START,
    );
    expect(rule).toMatchObject({
      mode: "AFTER_COMPLETION",
      weekdays: null,
      dayOfMonth: null,
      intervalCount: 2,
    });
  });

  it("produces rules the scheduling engine accepts", () => {
    const choices = [
      { mode: "fixed", intervalCount: 1, intervalUnit: "day" },
      { mode: "fixed", intervalCount: 2, intervalUnit: "week" },
      { mode: "fixed", intervalCount: 3, intervalUnit: "month" },
      { mode: "fixed", intervalCount: 1, intervalUnit: "year" },
      { mode: "after", intervalCount: 7, intervalUnit: "day" },
    ] as const;
    for (const choice of choices) {
      const rule = toScheduleInput({ ...choice }, START);
      expect(() => parseSchedule(rule)).not.toThrow();
    }
  });
});

describe("describeFrequency", () => {
  it("uses a short label for once-per-unit fixed schedules", () => {
    expect(
      describeFrequency({
        mode: "FIXED",
        intervalCount: 1,
        intervalUnit: "week",
      }),
    ).toBe("Wekelijks");
    expect(
      describeFrequency({
        mode: "FIXED",
        intervalCount: 1,
        intervalUnit: "day",
      }),
    ).toBe("Dagelijks");
  });

  it("describes longer intervals with the right Dutch plural", () => {
    expect(
      describeFrequency({
        mode: "FIXED",
        intervalCount: 2,
        intervalUnit: "week",
      }),
    ).toBe("Elke 2 weken");
    expect(
      describeFrequency({
        mode: "FIXED",
        intervalCount: 3,
        intervalUnit: "month",
      }),
    ).toBe("Elke 3 maanden");
  });

  it("marks after-completion schedules", () => {
    expect(
      describeFrequency({
        mode: "AFTER_COMPLETION",
        intervalCount: 1,
        intervalUnit: "week",
      }),
    ).toBe("Elke week na voltooiing");
    expect(
      describeFrequency({
        mode: "AFTER_COMPLETION",
        intervalCount: 5,
        intervalUnit: "day",
      }),
    ).toBe("Elke 5 dagen na voltooiing");
  });
});

describe("choiceFromSchedule", () => {
  it("returns no-repeat when there is no schedule", () => {
    expect(choiceFromSchedule(null)).toEqual({
      mode: "none",
      intervalCount: 1,
      intervalUnit: "week",
    });
  });

  it("maps a stored schedule back to the form choice", () => {
    expect(
      choiceFromSchedule({
        mode: "AFTER_COMPLETION",
        interval_count: 4,
        interval_unit: "day",
      }),
    ).toEqual({
      mode: "after",
      intervalCount: 4,
      intervalUnit: "day",
    });
  });
});
