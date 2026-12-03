import { parseLocalDate, type LocalDate } from "@/modules/scheduling/dates";
import type { ScheduleInput } from "@/modules/scheduling/schedule";

/**
 * Translates the simple frequency choices of the UI into a recurrence rule.
 * The rule itself is validated and applied by the scheduling service, so this file only maps the choice.
 */

export type FrequencyUnit = "day" | "week" | "month" | "year";
export type FrequencyMode = "none" | "fixed" | "after";

export interface FrequencyChoice {
  mode: FrequencyMode;
  intervalCount: number;
  intervalUnit: FrequencyUnit;
}

export const frequencyUnits: readonly FrequencyUnit[] = [
  "day",
  "week",
  "month",
  "year",
];

export const defaultFrequency: FrequencyChoice = {
  mode: "fixed",
  intervalCount: 1,
  intervalUnit: "week",
};

/** Returns the rule for a choice, or null when the task should have no recurrence. */
export function toScheduleInput(
  choice: FrequencyChoice,
  startDate: LocalDate,
): ScheduleInput | null {
  if (choice.mode === "none") return null;

  if (choice.mode === "after") {
    // After-completion rules cannot carry calendar fields.
    return {
      mode: "AFTER_COMPLETION",
      intervalCount: choice.intervalCount,
      intervalUnit: choice.intervalUnit,
      weekdays: null,
      dayOfMonth: null,
      startDate,
      endDate: null,
    };
  }

  const start = parseLocalDate(startDate);
  return {
    mode: "FIXED",
    intervalCount: choice.intervalCount,
    intervalUnit: choice.intervalUnit,
    // Weekly tasks fall on the weekday of the start date (ISO: 1 = Monday ... 7 = Sunday).
    weekdays: choice.intervalUnit === "week" ? [start.weekday] : null,
    // Monthly and yearly tasks fall on the day of the start date.
    dayOfMonth:
      choice.intervalUnit === "month" || choice.intervalUnit === "year"
        ? start.day
        : null,
    startDate,
    endDate: null,
  };
}

const singular: Record<FrequencyUnit, string> = {
  day: "dag",
  week: "week",
  month: "maand",
  year: "jaar",
};
const plural: Record<FrequencyUnit, string> = {
  day: "dagen",
  week: "weken",
  month: "maanden",
  year: "jaren",
};
const fixedOnce: Record<FrequencyUnit, string> = {
  day: "Dagelijks",
  week: "Wekelijks",
  month: "Maandelijks",
  year: "Jaarlijks",
};

/** The form choice that matches a stored schedule row, or "no repeat" when there is none. */
export function choiceFromSchedule(
  schedule: {
    mode: "FIXED" | "AFTER_COMPLETION";
    interval_count: number;
    interval_unit: FrequencyUnit;
  } | null,
): FrequencyChoice {
  if (!schedule)
    return { mode: "none", intervalCount: 1, intervalUnit: "week" };
  return {
    mode: schedule.mode === "FIXED" ? "fixed" : "after",
    intervalCount: schedule.interval_count,
    intervalUnit: schedule.interval_unit,
  };
}

/** Dutch description of a stored rule, for example "Wekelijks" or "Elke 3 maanden na voltooiing". */
export function describeFrequency(schedule: {
  mode: "FIXED" | "AFTER_COMPLETION";
  intervalCount: number;
  intervalUnit: FrequencyUnit;
}): string {
  const { mode, intervalCount: n, intervalUnit: unit } = schedule;

  if (mode === "AFTER_COMPLETION") {
    return n === 1
      ? `Elke ${singular[unit]} na voltooiing`
      : `Elke ${n} ${plural[unit]} na voltooiing`;
  }
  if (n === 1) return fixedOnce[unit];
  return `Elke ${n} ${plural[unit]}`;
}

/** A stable key for comparing two choices, used to skip needless schedule replacements. */
export function frequencyKey(choice: {
  mode: string;
  intervalCount: number;
  intervalUnit: string;
}): string {
  return `${choice.mode}|${choice.intervalCount}|${choice.intervalUnit}`;
}
