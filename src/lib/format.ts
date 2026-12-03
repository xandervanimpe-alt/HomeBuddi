import {
  daysBetween,
  parseLocalDate,
  type LocalDate,
} from "@/modules/scheduling/dates";

// Date-only values are calendar dates, so they are formatted in UTC to avoid a one-day shift.
const shortDay = new Intl.DateTimeFormat("nl-BE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** "Vandaag", "Morgen", "Gisteren" or a short date, relative to the household's today. */
export function dayLabel(date: LocalDate, today: LocalDate): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Vandaag";
  if (diff === 1) return "Morgen";
  if (diff === -1) return "Gisteren";
  return shortDay.format(parseLocalDate(date).toJSDate());
}

/** "2 dagen te laat" for an overdue date, or null when the date is not in the past. */
export function lateLabel(date: LocalDate, today: LocalDate): string | null {
  const days = daysBetween(date, today);
  if (days <= 0) return null;
  return days === 1 ? "1 dag te laat" : `${days} dagen te laat`;
}

/** Long date in the household's timezone, for example "donderdag 3 december". */
export function longDate(now: Date, timezone: string): string {
  return new Intl.DateTimeFormat("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(now);
}

/** A greeting that fits the time of day in the household's timezone. */
export function greeting(now: Date, timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("nl-BE", {
      hour: "numeric",
      hour12: false,
      timeZone: timezone,
    }).format(now),
  );
  if (hour < 12) return "Goedemorgen";
  if (hour < 18) return "Goedemiddag";
  return "Goedenavond";
}
