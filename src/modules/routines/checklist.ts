import { addDays, type LocalDate } from "../scheduling/dates";

/**
 * Pure checklist rules. No database, no clock: every input is passed in, so the rules are unit-tested directly.
 *
 * Daily routines: a tick counts for the calendar day it was made, so the list resets on the next day.
 * Two-weekly routines: a tick counts for the cycle that is open after the last completed cycle, so partial
 * progress never moves the schedule. Only a completed checklist advances the schedule (see service.ts).
 */

export type RoutineType = "daily" | "biweekly";

export interface StepRecord {
  id: string;
  position: number;
  archivedAt: string | null;
}

export interface StepTick {
  stepId: string;
  completedOn: LocalDate;
}

export interface ChecklistProgress {
  done: number;
  total: number;
  complete: boolean;
}

/** Days between two cycles of a routine. Daily is every day; two-weekly is every 14 days. */
export function routineIntervalDays(routine: RoutineType): number {
  return routine === "daily" ? 1 : 14;
}

/** Active steps in the order the user set. Archived steps are history and never shown. */
export function activeSteps<T extends StepRecord>(steps: readonly T[]): T[] {
  return steps
    .filter((s) => s.archivedAt === null)
    .sort((a, b) => a.position - b.position);
}

/** The step ids that count as ticked for the checklist as it is now. */
export function tickedStepIds(
  ticks: readonly StepTick[],
  routine: RoutineType,
  today: LocalDate,
  lastCompletedOn: LocalDate | null,
): Set<string> {
  const ids = new Set<string>();
  for (const tick of ticks) {
    if (routine === "daily") {
      if (tick.completedOn === today) ids.add(tick.stepId);
    } else if (lastCompletedOn === null || tick.completedOn > lastCompletedOn) {
      ids.add(tick.stepId);
    }
  }
  return ids;
}

/** Progress for a checklist, e.g. 4 of 8. A checklist with no active steps is never complete. */
export function checklistProgress(
  steps: readonly StepRecord[],
  ticked: ReadonlySet<string>,
): ChecklistProgress {
  const active = activeSteps(steps);
  const done = active.filter((s) => ticked.has(s.id)).length;
  return {
    done,
    total: active.length,
    complete: active.length > 0 && done === active.length,
  };
}

/** The next due date, counted from the actual completion date (never from the planned date). */
export function nextDueAfterCompletion(
  completedOn: LocalDate,
  routine: RoutineType,
): LocalDate {
  return addDays(completedOn, routineIntervalDays(routine));
}
