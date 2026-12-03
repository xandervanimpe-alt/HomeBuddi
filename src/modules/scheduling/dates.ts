import { DateTime } from "luxon";

/**
 * A calendar date without time or zone, formatted YYYY-MM-DD.
 * All recurrence math works on these, so daylight saving time cannot shift a due date.
 * Only completion instants carry a time, and they are converted to a household timezone.
 */
export type LocalDate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SchedulingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SchedulingError";
  }
}

export function isLocalDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  return DateTime.fromISO(value, { zone: "utc" }).isValid;
}

/** Parses a LocalDate into a UTC DateTime at midnight. UTC is used only for calendar arithmetic. */
export function parseLocalDate(value: string): DateTime {
  if (!isLocalDate(value)) {
    throw new SchedulingError(`Not a valid YYYY-MM-DD calendar date: ${value}`);
  }
  return DateTime.fromISO(value, { zone: "utc" }).startOf("day");
}

export function formatLocalDate(dt: DateTime): LocalDate {
  return dt.toFormat("yyyy-MM-dd");
}

export function addDays(value: LocalDate, days: number): LocalDate {
  return formatLocalDate(parseLocalDate(value).plus({ days }));
}

/** Whole days from a to b (negative if b is before a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round(parseLocalDate(b).diff(parseLocalDate(a), "days").days);
}

/**
 * Adds whole months and clamps the day to the last day of the target month.
 * Jan 31 + 1 month = Feb 28 (Feb 29 in a leap year). Day 30 in February = last day of February.
 */
export function addMonthsClamped(
  dt: DateTime,
  months: number,
  preferredDay: number,
): DateTime {
  const target = dt.startOf("month").plus({ months });
  return target.set({ day: Math.min(preferredDay, target.daysInMonth ?? 28) });
}

/** Converts a UTC instant (ISO string or Date) to the calendar date in the given timezone. */
export function localDateOf(
  instant: string | Date,
  timezone: string,
): LocalDate {
  const dt =
    typeof instant === "string"
      ? DateTime.fromISO(instant).setZone(timezone)
      : DateTime.fromJSDate(instant).setZone(timezone);
  if (!dt.isValid) {
    throw new SchedulingError(
      `Invalid instant or timezone: ${String(instant)} / ${timezone}`,
    );
  }
  return formatLocalDate(dt);
}

/** "Today" for a household: the calendar date in its timezone at the given moment. */
export function todayIn(timezone: string, now: Date = new Date()): LocalDate {
  return localDateOf(now, timezone);
}

export function isValidTimezone(timezone: string): boolean {
  return DateTime.now().setZone(timezone).isValid;
}
