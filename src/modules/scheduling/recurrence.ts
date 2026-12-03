import { DateTime } from "luxon";
import {
  LocalDate,
  SchedulingError,
  addDays,
  addMonthsClamped,
  daysBetween,
  parseLocalDate,
  formatLocalDate,
} from "./dates";
import type { Schedule } from "./schedule";

/** Search stops here when a schedule has no end date. */
const SEARCH_LIMIT: LocalDate = "2300-12-31";
const SEARCH_WINDOW_DAYS = 732;

function assertFixed(schedule: Schedule): void {
  if (schedule.mode !== "FIXED") {
    throw new SchedulingError(
      "AFTER_COMPLETION schedules have no fixed dates; use nextDueAfterCompletion",
    );
  }
}

/**
 * All FIXED occurrence dates in [from, to], inclusive, sorted, unique.
 * Dates before the start date and after the end date are never returned.
 */
export function occurrencesBetween(
  schedule: Schedule,
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  assertFixed(schedule);

  const limit =
    schedule.endDate !== null && schedule.endDate < to ? schedule.endDate : to;
  if (limit < from) return [];

  const start = parseLocalDate(schedule.startDate);
  const fromDt = parseLocalDate(from);
  const limitDt = parseLocalDate(limit);
  const startDt = start;
  const result: LocalDate[] = [];

  const keep = (dt: DateTime): boolean =>
    dt >= startDt && dt >= fromDt && dt <= limitDt;

  switch (schedule.intervalUnit) {
    case "day": {
      const n = schedule.intervalCount;
      const kStart = Math.max(
        0,
        Math.floor(daysBetween(schedule.startDate, from) / n) - 1,
      );
      for (let k = kStart; ; k++) {
        const dt = start.plus({ days: k * n });
        if (dt > limitDt) break;
        if (keep(dt)) result.push(formatLocalDate(dt));
      }
      break;
    }

    case "week": {
      const n = schedule.intervalCount;
      // Week 0 is the ISO week of the start date. Every n-th week from there is active.
      const anchorMonday = start.minus({ days: start.weekday - 1 });
      const weekdays = [...(schedule.weekdays ?? [start.weekday])].sort(
        (a, b) => a - b,
      );
      const wStart = Math.max(
        0,
        Math.floor(daysBetween(formatLocalDate(anchorMonday), from) / (7 * n)) -
          1,
      );
      for (let w = wStart; ; w++) {
        const monday = anchorMonday.plus({ weeks: w * n });
        if (monday > limitDt) break;
        for (const weekday of weekdays) {
          const dt = monday.plus({ days: weekday - 1 });
          if (keep(dt)) result.push(formatLocalDate(dt));
        }
      }
      break;
    }

    case "month":
    case "year": {
      const stepMonths =
        schedule.intervalUnit === "year"
          ? 12 * schedule.intervalCount
          : schedule.intervalCount;
      const preferredDay = schedule.dayOfMonth ?? start.day;
      const startIndex = start.year * 12 + (start.month - 1);
      const fromIndex = fromDt.year * 12 + (fromDt.month - 1);
      const kStart = Math.max(
        0,
        Math.floor((fromIndex - startIndex) / stepMonths) - 1,
      );
      for (let k = kStart; ; k++) {
        const dt = addMonthsClamped(start, k * stepMonths, preferredDay);
        if (dt > limitDt) break;
        if (keep(dt)) result.push(formatLocalDate(dt));
      }
      break;
    }
  }

  return [...new Set(result)].sort();
}

/** The next FIXED occurrence strictly after `after`, or null if the schedule has ended. */
export function nextFixedOccurrence(
  schedule: Schedule,
  after: LocalDate,
): LocalDate | null {
  assertFixed(schedule);
  const hardLimit = schedule.endDate ?? SEARCH_LIMIT;
  let cursor = addDays(after, 1);
  while (cursor <= hardLimit) {
    const to =
      addDays(cursor, SEARCH_WINDOW_DAYS) < hardLimit
        ? addDays(cursor, SEARCH_WINDOW_DAYS)
        : hardLimit;
    const found = occurrencesBetween(schedule, cursor, to);
    if (found.length > 0) return found[0] ?? null;
    cursor = addDays(to, 1);
  }
  return null;
}

/** The first `count` FIXED occurrences on or after `from`. */
export function upcomingOccurrences(
  schedule: Schedule,
  from: LocalDate,
  count: number,
): LocalDate[] {
  assertFixed(schedule);
  const hardLimit = schedule.endDate ?? SEARCH_LIMIT;
  const results: LocalDate[] = [];
  let cursor = from;
  while (results.length < count && cursor <= hardLimit) {
    const to =
      addDays(cursor, SEARCH_WINDOW_DAYS) < hardLimit
        ? addDays(cursor, SEARCH_WINDOW_DAYS)
        : hardLimit;
    results.push(...occurrencesBetween(schedule, cursor, to));
    cursor = addDays(to, 1);
  }
  return results.slice(0, count);
}

/**
 * AFTER_COMPLETION: the next due date counted from the actual completion date.
 * Returns null when that date falls after the schedule's end date.
 *
 * Month and year steps keep the completion day, clamped to the month end.
 * Because each step counts from the previous completion, a day-31 task drifts to the 28th
 * after a February completion. That is the intended meaning of "after completion".
 */
export function nextDueAfterCompletion(
  schedule: Schedule,
  completedOn: LocalDate,
): LocalDate | null {
  if (schedule.mode !== "AFTER_COMPLETION") {
    throw new SchedulingError(
      "nextDueAfterCompletion requires an AFTER_COMPLETION schedule",
    );
  }
  const base = parseLocalDate(completedOn);
  const n = schedule.intervalCount;

  let next: DateTime;
  switch (schedule.intervalUnit) {
    case "day":
      next = base.plus({ days: n });
      break;
    case "week":
      next = base.plus({ days: 7 * n });
      break;
    case "month":
      next = addMonthsClamped(base, n, base.day);
      break;
    case "year":
      next = addMonthsClamped(base, 12 * n, base.day);
      break;
  }

  const nextDate = formatLocalDate(next);
  if (schedule.endDate !== null && nextDate > schedule.endDate) return null;
  return nextDate;
}
