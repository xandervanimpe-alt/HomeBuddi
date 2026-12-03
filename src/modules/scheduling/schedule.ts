import { z } from "zod";
import { isLocalDate } from "./dates";

/**
 * Validates a recurrence rule. The rules mirror the CHECK constraints in the database
 * (supabase/migrations/20261202100004_tasks_scheduling_history.sql), so an invalid rule
 * is rejected here before it reaches the database.
 */
const localDate = z
  .string()
  .refine(isLocalDate, "Ongeldige datum, verwacht YYYY-MM-DD");

export const scheduleInputSchema = z
  .object({
    mode: z.enum(["FIXED", "AFTER_COMPLETION"]),
    intervalCount: z.number().int().min(1).max(366).default(1),
    intervalUnit: z.enum(["day", "week", "month", "year"]),
    /** ISO weekdays: 1 = Monday ... 7 = Sunday. Only with unit 'week'. */
    weekdays: z
      .array(z.number().int().min(1).max(7))
      .min(1)
      .max(7)
      .nullable()
      .default(null),
    /** Only with unit 'month' or 'year'. Days 29-31 clamp to the end of short months. */
    dayOfMonth: z.number().int().min(1).max(31).nullable().default(null),
    startDate: localDate,
    endDate: localDate.nullable().default(null),
  })
  .superRefine((s, ctx) => {
    if (s.weekdays !== null) {
      if (s.intervalUnit !== "week") {
        ctx.addIssue({
          code: "custom",
          path: ["weekdays"],
          message: "Weekdagen kunnen alleen bij een wekelijkse herhaling",
        });
      }
      if (new Set(s.weekdays).size !== s.weekdays.length) {
        ctx.addIssue({
          code: "custom",
          path: ["weekdays"],
          message: "Weekdagen mogen niet dubbel voorkomen",
        });
      }
    }
    if (
      s.dayOfMonth !== null &&
      s.intervalUnit !== "month" &&
      s.intervalUnit !== "year"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["dayOfMonth"],
        message:
          "Dag van de maand kan alleen bij een maandelijkse of jaarlijkse herhaling",
      });
    }
    if (
      s.mode === "AFTER_COMPLETION" &&
      (s.weekdays !== null || s.dayOfMonth !== null)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["mode"],
        message: "Herhaling na voltooiing kan geen kalendervelden hebben",
      });
    }
    if (s.endDate !== null && s.endDate < s.startDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "Einddatum ligt voor de startdatum",
      });
    }
  });

export type ScheduleInput = z.input<typeof scheduleInputSchema>;
export type Schedule = z.output<typeof scheduleInputSchema>;

/** Parses and validates a recurrence rule. Throws a ZodError on invalid input. */
export function parseSchedule(input: unknown): Schedule {
  return scheduleInputSchema.parse(input);
}
