import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import {
  DomainError,
  mapDbError,
  unwrap,
  unwrapMaybe,
} from "../../lib/db/errors";
import { parseInput, uuid } from "../shared/validation";
import { todayIn, type LocalDate } from "../scheduling/dates";
import {
  checklistProgress,
  tickedStepIds,
  type ChecklistProgress,
  type RoutineType,
} from "./checklist";

const text = (max: number) => z.string().trim().min(1).max(max);

const addStepInput = z.object({
  householdId: uuid,
  taskId: uuid,
  title: text(200),
  explanation: z.string().trim().max(1000).nullish(),
});

const updateStepInput = z
  .object({
    stepId: uuid,
    title: text(200).optional(),
    explanation: z.string().trim().max(1000).nullish(),
  })
  .refine((v) => Object.keys(v).length > 1, "Niets om bij te werken");

const tickInput = z.object({
  householdId: uuid,
  stepId: uuid,
  timezone: z.string().min(1),
});
const checklistInput = z.object({
  householdId: uuid,
  taskId: uuid,
  timezone: z.string().min(1),
});

/** Steps of a routine in the order the user set. Archived steps are included, so history can be shown. */
export async function listRoutineSteps(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"routine_steps">[]> {
  parseInput(uuid, taskId);
  const result = await client
    .from("routine_steps")
    .select("*")
    .eq("task_id", taskId)
    .order("position");
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

/** Adds a step at the end of the list. Position is one more than the current highest position. */
export async function addRoutineStep(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"routine_steps">> {
  const p = parseInput(addStepInput, input);
  const existing = await listRoutineSteps(client, p.taskId);
  const position = existing.reduce(
    (max, s) => Math.max(max, s.position + 1),
    0,
  );
  const result = await client
    .from("routine_steps")
    .insert({
      household_id: p.householdId,
      task_id: p.taskId,
      title: p.title,
      explanation: p.explanation ?? null,
      position,
    })
    .select("*")
    .single();
  return unwrap(result);
}

export async function updateRoutineStep(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"routine_steps">> {
  const p = parseInput(updateStepInput, input);
  const patch: { title?: string; explanation?: string | null } = {};
  if (p.title !== undefined) patch.title = p.title;
  if (p.explanation !== undefined) patch.explanation = p.explanation ?? null;
  const result = await client
    .from("routine_steps")
    .update(patch)
    .eq("id", p.stepId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError("NOT_FOUND", "Step not found or not accessible");
  return row;
}

/** Archives a step instead of deleting it, because earlier ticks point at it. */
export async function archiveRoutineStep(
  client: HomebuddiClient,
  stepId: string,
): Promise<void> {
  parseInput(uuid, stepId);
  const result = await client
    .from("routine_steps")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", stepId)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError("NOT_FOUND", "Step not found or not accessible");
}

/**
 * Ticks a step for today in the household timezone. Ticking twice on the same day is harmless:
 * the unique (step, day) key makes the second tick a no-op.
 */
export async function tickStep(
  client: HomebuddiClient,
  input: unknown,
  now: Date = new Date(),
): Promise<void> {
  const p = parseInput(tickInput, input);
  const result = await client.from("step_completions").insert({
    household_id: p.householdId,
    step_id: p.stepId,
    completed_on: todayIn(p.timezone, now),
  });
  if (result.error && result.error.code !== "23505")
    throw mapDbError(result.error);
}

/** Unticks a step for today. The tick row is kept and marked, so the history of ticks stays complete. */
export async function untickStep(
  client: HomebuddiClient,
  input: unknown,
  now: Date = new Date(),
): Promise<void> {
  const p = parseInput(tickInput, input);
  const result = await client
    .from("step_completions")
    .update({ unticked_at: now.toISOString() })
    .eq("step_id", p.stepId)
    .eq("completed_on", todayIn(p.timezone, now))
    .is("unticked_at", null)
    .select("id");
  if (result.error) throw mapDbError(result.error);
}

export interface ChecklistState {
  routine: RoutineType;
  progress: ChecklistProgress;
  tickedStepIds: string[];
  lastCompletedOn: LocalDate | null;
}

/** Reads the checklist state for a routine task: which steps are ticked and whether all are done. */
export async function getChecklistState(
  client: HomebuddiClient,
  input: unknown,
  now: Date = new Date(),
): Promise<ChecklistState> {
  const p = parseInput(checklistInput, input);
  const task = unwrap(
    await client
      .from("tasks")
      .select("routine_type")
      .eq("id", p.taskId)
      .single(),
  );
  if (!task.routine_type)
    throw new DomainError(
      "INVALID_STATE",
      "Deze taak is geen dagelijkse of tweewekelijkse routine",
    );
  const routine: RoutineType = task.routine_type;

  const steps = await listRoutineSteps(client, p.taskId);
  const stepIds = steps.map((s) => s.id);

  const lastCompletion = unwrapMaybe<{ completed_on: string }>(
    await client
      .from("task_completions")
      .select("completed_on")
      .eq("task_id", p.taskId)
      .order("completed_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  const lastCompletedOn: LocalDate | null =
    lastCompletion?.completed_on ?? null;

  const ticks =
    stepIds.length === 0
      ? []
      : unwrap(
          await client
            .from("step_completions")
            .select("step_id, completed_on")
            .in("step_id", stepIds)
            .is("unticked_at", null),
        );
  const today = todayIn(p.timezone, now);
  const ticked = tickedStepIds(
    ticks.map((t) => ({ stepId: t.step_id, completedOn: t.completed_on })),
    routine,
    today,
    lastCompletedOn,
  );
  const records = steps.map((s) => ({
    id: s.id,
    position: s.position,
    archivedAt: s.archived_at,
  }));
  return {
    routine,
    progress: checklistProgress(records, ticked),
    tickedStepIds: [...ticked],
    lastCompletedOn,
  };
}

/**
 * Completes a routine only when every active step is ticked. A partial checklist is refused, so it can
 * never move the schedule. Completion goes through the existing complete_occurrence function.
 */
export async function completeRoutine(
  client: HomebuddiClient,
  input: unknown,
  now: Date = new Date(),
): Promise<string> {
  const p = parseInput(checklistInput, input);
  const state = await getChecklistState(client, p, now);
  if (!state.progress.complete) {
    throw new DomainError(
      "INVALID_STATE",
      `Nog niet alle stappen zijn afgevinkt (${state.progress.done}/${state.progress.total})`,
    );
  }
  const occurrence = await client
    .from("task_occurrences")
    .select("id")
    .eq("task_id", p.taskId)
    .eq("status", "scheduled")
    .order("due_date", { ascending: true })
    .limit(1)
    .maybeSingle();
  const occurrenceRow = unwrapMaybe(occurrence);
  if (!occurrenceRow)
    throw new DomainError("NOT_FOUND", "Geen geplande beurt om af te ronden");

  return unwrap<string>(
    await client.rpc("complete_occurrence", {
      p_occurrence_id: occurrenceRow.id,
      p_completed_at: now.toISOString(),
    }),
  );
}

/** Room supply items: informational, free text, per room. Renaming one never touches other rooms. */
export async function listRoomSupplyItems(
  client: HomebuddiClient,
  roomId: string,
): Promise<Row<"room_supply_items">[]> {
  parseInput(uuid, roomId);
  const result = await client
    .from("room_supply_items")
    .select("*")
    .eq("room_id", roomId)
    .order("position");
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

export async function addRoomSupplyItem(
  client: HomebuddiClient,
  input: { householdId: string; roomId: string; name: string },
): Promise<Row<"room_supply_items">> {
  const p = parseInput(
    z.object({ householdId: uuid, roomId: uuid, name: text(120) }),
    input,
  );
  const existing = await listRoomSupplyItems(client, p.roomId);
  const position = existing.reduce(
    (max, s) => Math.max(max, s.position + 1),
    0,
  );
  return unwrap(
    await client
      .from("room_supply_items")
      .insert({
        household_id: p.householdId,
        room_id: p.roomId,
        name: p.name,
        position,
      })
      .select("*")
      .single(),
  );
}

export async function renameRoomSupplyItem(
  client: HomebuddiClient,
  itemId: string,
  name: string,
): Promise<void> {
  parseInput(uuid, itemId);
  const trimmed = parseInput(text(120), name);
  const result = await client
    .from("room_supply_items")
    .update({ name: trimmed })
    .eq("id", itemId)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError("NOT_FOUND", "Item not found or not accessible");
}

export async function removeRoomSupplyItem(
  client: HomebuddiClient,
  itemId: string,
): Promise<void> {
  parseInput(uuid, itemId);
  const result = await client
    .from("room_supply_items")
    .delete()
    .eq("id", itemId)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError("NOT_FOUND", "Item not found or not accessible");
}
