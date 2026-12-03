import { describe, expect, it } from "vitest";
import {
  isValidTimezone,
  localDateOf,
  addDays,
  daysBetween,
} from "../../src/modules/scheduling";

describe("date helpers", () => {
  it("rejects non-existent calendar dates", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(/Not a valid/);
  });

  it("counts days across a leap day", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2027-02-28", "2027-03-01")).toBe(1);
  });

  it("knows which timezones exist", () => {
    expect(isValidTimezone("Europe/Brussels")).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
  });

  it("converts instants in Brussels across the spring and autumn changes", () => {
    expect(localDateOf("2026-03-29T00:30:00+01:00", "Europe/Brussels")).toBe(
      "2026-03-29",
    );
    expect(localDateOf("2026-10-25T00:30:00+02:00", "Europe/Brussels")).toBe(
      "2026-10-25",
    );
  });
});
