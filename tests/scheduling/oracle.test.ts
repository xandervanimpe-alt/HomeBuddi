import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  parseSchedule,
  occurrencesBetween,
  addDays,
  type Schedule,
} from "../../src/modules/scheduling";

/**
 * Cross-check: the generator is compared against a slow, independent, day-by-day predicate.
 * The predicate is written from the rule definition, not from the generator's loops, so a shared bug is unlikely.
 */

function daysInMonth(y: number, m: number): number {
  return DateTime.utc(y, m, 1).daysInMonth ?? 28;
}

function matchesRule(s: Schedule, iso: string): boolean {
  const d = DateTime.fromISO(iso, { zone: "utc" });
  const start = DateTime.fromISO(s.startDate, { zone: "utc" });
  if (d < start) return false;
  if (s.endDate !== null && iso > s.endDate) return false;
  const n = s.intervalCount;

  switch (s.intervalUnit) {
    case "day":
      return Math.round(d.diff(start, "days").days) % n === 0;

    case "week": {
      const monday = (x: DateTime) => x.minus({ days: x.weekday - 1 });
      const weeks = Math.round(monday(d).diff(monday(start), "days").days) / 7;
      const days = s.weekdays ?? [start.weekday];
      return weeks % n === 0 && days.includes(d.weekday);
    }

    case "month":
    case "year": {
      const monthsBetween =
        (d.year - start.year) * 12 + (d.month - start.month);
      const step = s.intervalUnit === "year" ? 12 * n : n;
      const wanted = Math.min(
        s.dayOfMonth ?? start.day,
        daysInMonth(d.year, d.month),
      );
      return monthsBetween % step === 0 && d.day === wanted;
    }
  }
}

function reference(s: Schedule, from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (matchesRule(s, day)) out.push(day);
  }
  return out;
}

/** Deterministic pseudo-random generator so failures are reproducible. */
function rng(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

describe("generator agrees with an independent day-by-day reference", () => {
  it("for 300 random fixed rules over two years", () => {
    const rand = rng(20261202);
    const pick = <T>(xs: readonly T[]): T =>
      xs[Math.floor(rand() * xs.length)] as T;
    const window = { from: "2026-01-01", to: "2027-12-31" };
    let checked = 0;

    for (let i = 0; i < 300; i++) {
      const unit = pick(["day", "week", "month", "year"] as const);
      const startOffset = Math.floor(rand() * 400) - 100;
      const startDate = addDays("2026-06-15", startOffset);
      const input: Record<string, unknown> = {
        mode: "FIXED",
        intervalCount:
          unit === "day"
            ? 1 + Math.floor(rand() * 40)
            : 1 + Math.floor(rand() * 4),
        intervalUnit: unit,
        startDate,
      };
      if (unit === "week" && rand() < 0.6) {
        const days = new Set<number>();
        const count = 1 + Math.floor(rand() * 4);
        while (days.size < count) days.add(1 + Math.floor(rand() * 7));
        input.weekdays = [...days];
      }
      if ((unit === "month" || unit === "year") && rand() < 0.6) {
        input.dayOfMonth = 1 + Math.floor(rand() * 31);
      }
      if (rand() < 0.3) {
        input.endDate = addDays(startDate, Math.floor(rand() * 900));
      }

      const s = parseSchedule(input);
      expect(
        occurrencesBetween(s, window.from, window.to),
        JSON.stringify(input),
      ).toEqual(reference(s, window.from, window.to));
      checked++;
    }
    expect(checked).toBe(300);
  }, 60_000); // day-by-day reference is intentionally slow
});
