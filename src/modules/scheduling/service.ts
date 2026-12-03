import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import {
  mapDbError,
  throwIfError,
  unwrap,
  unwrapMaybe,
} from "../../lib/db/errors";
import { getTask } from "../tasks/service";
import { parseInput, uuid } from "../shared/validation";
import { addDays, localDateOf, todayIn, type LocalDate } from "./dates";
import { nextDueAfterCompletion, occurrencesBetween } from "./recurrence";
import {
  planCompletion,
  planFixedGeneration,
  planReschedule,
  type OccurrenceRecord,
  type PlannedOccurrence,
} from "./occurrences";
import { parseSchedule, scheduleInputSchema, type Schedule } from "./schedule";

// The scheduling service is the only place that combines the pure engine with the database.
// The engine decides what should exist; the database enforces that it stays consistent.

export interface GenerationOptions {
  /** The clock. Injected so tests and background jobs are deterministic. */
  now?: Date;
  /** How many days ahead to create FIXED occurrences. */
  horizonDays?: number;
}

export interface GenerationResult {
  scheduleId: string | null;
  created: number;
  /** Dates the schedule wants but a live occurrence already occupies. Reported for the user to decide. */
  conflicts: PlannedOccurrence[];
}

/** Passes NULL for a nullable SQL parameter (see replace_task_schedule). */
function nullable<T>(value: T | null): T {
  return value as T;
}

const horizon = z.number().int().min(1).max(730);

const setScheduleInput = z.object({
  taskId: uuid,
  mode: scheduleInputSchema.shape.mode,
  intervalCount: scheduleInputSchema.shape.intervalCount,
  intervalUnit: scheduleInputSchema.shape.intervalUnit,
  weekdays: scheduleInputSchema.shape.weekdays,
  dayOfMonth: scheduleInputSchema.shape.dayOfMonth,
  startDate: scheduleInputSchema.shape.startDate,
  endDate: scheduleInputSchema.shape.endDate,
});

/**
 * Replaces the task's active schedule. The old schedule is kept with ended_at set, so history stays intact.
 * Then creates the occurrences for the planning horizon.
 */
export async function setTaskSchedule(
  client: HomebuddiClient,
  input: unknown,
  options: GenerationOptions = {},
): Promise<GenerationResult> {
  const p = parseInput(setScheduleInput, input);
  // Validate the full rule with the engine, so the same rules apply here as in the database.
  const rule = parseInput(scheduleInputSchema, {
    mode: p.mode,
    intervalCount: p.intervalCount,
    intervalUnit: p.intervalUnit,
    weekdays: p.weekdays ?? null,
    dayOfMonth: p.dayOfMonth ?? null,
    startDate: p.startDate,
    endDate: p.endDate ?? null,
  });

  // The generator types nullable SQL parameters as non-null. PostgreSQL needs every parameter present,
  // and accepts NULL for the nullable ones, so NULL is passed explicitly.
  const result = await client.rpc("replace_task_schedule", {
    p_task_id: p.taskId,
    p_mode: rule.mode,
    p_interval_count: rule.intervalCount,
    p_interval_unit: rule.intervalUnit,
    p_weekdays: nullable(rule.weekdays),
    p_day_of_month: nullable(rule.dayOfMonth),
    p_start_date: rule.startDate,
    p_end_date: nullable(rule.endDate),
  });
  unwrap<string>(result);

  return generateOccurrences(client, p.taskId, options);
}

/** All active schedules of a household in one query, so lists can show frequencies without a query per task. */
export async function listActiveSchedules(
  client: HomebuddiClient,
  householdId: string,
): Promise<Row<"task_schedules">[]> {
  parseInput(uuid, householdId);
  const result = await client
    .from("task_schedules")
    .select("*")
    .eq("household_id", householdId)
    .is("ended_at", null);
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

/** Returns the active schedule row of a task, or null when the task has no schedule (ad-hoc task). */
export async function getActiveSchedule(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"task_schedules"> | null> {
  parseInput(uuid, taskId);
  return unwrapMaybe(
    await client
      .from("task_schedules")
      .select("*")
      .eq("task_id", taskId)
      .is("ended_at", null)
      .maybeSingle(),
  );
}

function toEngineSchedule(row: Row<"task_schedules">): Schedule {
  return parseSchedule({
    mode: row.mode,
    intervalCount: row.interval_count,
    intervalUnit: row.interval_unit,
    weekdays: row.weekdays ?? null,
    dayOfMonth: row.day_of_month ?? null,
    startDate: row.start_date,
    endDate: row.end_date ?? null,
  });
}

function toRecord(
  row: Pick<
    Row<"task_occurrences">,
    "id" | "schedule_id" | "original_due_date" | "due_date" | "status"
  >,
): OccurrenceRecord {
  return {
    id: row.id,
    scheduleId: row.schedule_id,
    originalDueDate: row.original_due_date,
    dueDate: row.due_date,
    status: row.status,
  };
}

/** Inserts planned occurrences one by one. A duplicate (created by a concurrent run) is skipped, not an error. */
async function insertPlanned(
  client: HomebuddiClient,
  task: Pick<Row<"tasks">, "id" | "household_id">,
  scheduleId: string,
  planned: readonly PlannedOccurrence[],
): Promise<number> {
  let created = 0;
  for (const p of planned) {
    const result = await client.from("task_occurrences").insert({
      household_id: task.household_id,
      task_id: task.id,
      schedule_id: scheduleId,
      original_due_date: p.originalDueDate,
      due_date: p.dueDate,
      status: "scheduled",
    });
    if (result.error) {
      if (result.error.code === "23505") continue; // already generated by an earlier or concurrent run
      throw mapDbError(result.error);
    }
    created++;
  }
  return created;
}

/**
 * Creates the occurrences that should exist for a task. Safe to call any number of times:
 * the database's unique indexes and the planner both prevent duplicates.
 *
 * FIXED: creates occurrences from today up to the horizon.
 * AFTER_COMPLETION: creates the next occurrence if none is open. The date counts from the last completion,
 * or from the start date when nothing was completed yet.
 */
export async function generateOccurrences(
  client: HomebuddiClient,
  taskId: string,
  options: GenerationOptions = {},
): Promise<GenerationResult> {
  parseInput(uuid, taskId);
  const horizonDays = parseInput(horizon, options.horizonDays ?? 90);
  const now = options.now ?? new Date();

  const task = await getTask(client, taskId);
  const household = unwrap(
    await client
      .from("households")
      .select("timezone")
      .eq("id", task.household_id)
      .single(),
  );
  const today = todayIn(household.timezone, now);

  const activeRow = await getActiveSchedule(client, taskId);
  if (!activeRow) return { scheduleId: null, created: 0, conflicts: [] };

  const schedule = toEngineSchedule(activeRow);
  const occurrences = unwrap(
    await client
      .from("task_occurrences")
      .select("id, schedule_id, original_due_date, due_date, status")
      .eq("task_id", taskId),
  ).map(toRecord);

  if (schedule.mode === "FIXED") {
    const from = today > schedule.startDate ? today : schedule.startDate;
    const to = addDays(today, horizonDays);
    if (from > to)
      return { scheduleId: activeRow.id, created: 0, conflicts: [] };

    const plan = planFixedGeneration(schedule, activeRow.id, occurrences, {
      from,
      to,
    });
    const created = await insertPlanned(
      client,
      task,
      activeRow.id,
      plan.toCreate,
    );
    return { scheduleId: activeRow.id, created, conflicts: plan.conflicts };
  }

  // AFTER_COMPLETION: keep exactly one open occurrence per active schedule.
  const hasOpen = occurrences.some(
    (o) => o.scheduleId === activeRow.id && o.status === "scheduled",
  );
  if (hasOpen) return { scheduleId: activeRow.id, created: 0, conflicts: [] };

  const lastResult = await client
    .from("task_completions")
    .select("completed_on")
    .eq("task_id", taskId)
    .order("completed_at", { ascending: false })
    .limit(1);
  if (lastResult.error) throw mapDbError(lastResult.error);
  const lastCompletion = lastResult.data[0] ?? null;
  const candidate: LocalDate | null = lastCompletion
    ? nextDueAfterCompletion(schedule, lastCompletion.completed_on)
    : schedule.startDate;
  if (candidate === null)
    return { scheduleId: activeRow.id, created: 0, conflicts: [] };

  const created = await insertPlanned(client, task, activeRow.id, [
    { originalDueDate: candidate, dueDate: candidate },
  ]);
  return { scheduleId: activeRow.id, created, conflicts: [] };
}

export interface CompleteInput {
  occurrenceId: string;
  minutesSpent?: number | null;
  notes?: string | null;
  completedAt?: string;
}

/**
 * Records a completion. Retry-safe: completing twice returns the same completion id.
 * Afterwards, the next occurrence of an AFTER_COMPLETION schedule is created from the completion date.
 */
export async function completeOccurrence(
  client: HomebuddiClient,
  input: unknown,
  options: GenerationOptions = {},
): Promise<string> {
  const p = parseInput(
    z.object({
      occurrenceId: uuid,
      minutesSpent: z.number().int().min(1).max(1440).nullish(),
      notes: z.string().trim().max(2000).nullish(),
      completedAt: z.iso.datetime({ offset: true }).optional(),
    }),
    input,
  ) as CompleteInput;

  const completionId = unwrap<string>(
    await client.rpc("complete_occurrence", {
      p_occurrence_id: p.occurrenceId,
      p_minutes_spent: p.minutesSpent ?? undefined,
      p_notes: p.notes ?? undefined,
      p_completed_at: p.completedAt ?? new Date().toISOString(),
    }),
  );

  const occurrence = unwrap(
    await client
      .from("task_occurrences")
      .select("task_id")
      .eq("id", p.occurrenceId)
      .single(),
  );
  await generateOccurrences(client, occurrence.task_id, options);
  return completionId;
}

export async function rescheduleOccurrence(
  client: HomebuddiClient,
  input: unknown,
): Promise<string> {
  const p = parseInput(
    z.object({
      occurrenceId: uuid,
      newDueDate: scheduleInputSchema.shape.startDate,
    }),
    input,
  );
  return unwrap<string>(
    await client.rpc("reschedule_occurrence", {
      p_occurrence_id: p.occurrenceId,
      p_new_due_date: p.newDueDate,
    }),
  );
}

/**
 * Cancels a scheduled occurrence. The date is not generated again.
 * The database function checks the status and records the change; RLS alone does not allow direct updates.
 */
export async function cancelOccurrence(
  client: HomebuddiClient,
  occurrenceId: string,
  options: GenerationOptions = {},
): Promise<void> {
  parseInput(uuid, occurrenceId);
  const taskRow = unwrap(
    await client
      .from("task_occurrences")
      .select("task_id")
      .eq("id", occurrenceId)
      .single(),
  );
  throwIfError(
    await client.rpc("cancel_occurrence", { p_occurrence_id: occurrenceId }),
  );
  await generateOccurrences(client, taskRow.task_id, options);
}

export interface OccurrenceFilter {
  taskId?: string;
  status?: Row<"task_occurrences">["status"];
  from?: LocalDate;
  to?: LocalDate;
}

const occurrenceFilter = z.object({
  taskId: uuid.optional(),
  status: z
    .enum(["scheduled", "completed", "skipped", "rescheduled", "cancelled"])
    .optional(),
  from: scheduleInputSchema.shape.startDate.optional(),
  to: scheduleInputSchema.shape.startDate.optional(),
});

export async function listOccurrences(
  client: HomebuddiClient,
  householdId: string,
  filter: unknown = {},
): Promise<Row<"task_occurrences">[]> {
  parseInput(uuid, householdId);
  const f = parseInput(occurrenceFilter, filter);
  let query = client
    .from("task_occurrences")
    .select("*")
    .eq("household_id", householdId)
    .order("due_date", { ascending: true });
  if (f.taskId) query = query.eq("task_id", f.taskId);
  if (f.status) query = query.eq("status", f.status);
  if (f.from) query = query.gte("due_date", f.from);
  if (f.to) query = query.lte("due_date", f.to);
  const result = await query;
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

/**
 * Scheduled occurrences before "today" in the household's timezone.
 * Overdue is derived, not stored, so there is nothing to keep in sync.
 */
export async function listOverdueOccurrences(
  client: HomebuddiClient,
  householdId: string,
  options: { now?: Date } = {},
): Promise<Row<"task_occurrences">[]> {
  parseInput(uuid, householdId);
  const household = unwrap(
    await client
      .from("households")
      .select("timezone")
      .eq("id", householdId)
      .single(),
  );
  const today = todayIn(household.timezone, options.now ?? new Date());
  const result = await client
    .from("task_occurrences")
    .select("*")
    .eq("household_id", householdId)
    .eq("status", "scheduled")
    .lt("due_date", today)
    .order("due_date", { ascending: true });
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

// Re-exported so callers can plan in memory without touching the database.
export { planCompletion, planReschedule, localDateOf };
