import { z } from "zod";
import type { HomebuddiClient, Row, UpdateRow } from "../../lib/db/types";
import {
  DomainError,
  mapDbError,
  unwrap,
  unwrapMaybe,
} from "../../lib/db/errors";
import { parseInput, uuid } from "../shared/validation";

export const taskCategories = ["cleaning", "maintenance", "routine"] as const;

const title = z.string().trim().min(1, "Titel is verplicht").max(200);
const minutes = z.number().int().min(1).max(1440);

const createTaskInput = z.object({
  /** Client-generated id. Retrying with the same id returns the existing task instead of a duplicate. */
  id: uuid.optional(),
  householdId: uuid,
  title,
  description: z.string().trim().max(5000).nullish(),
  category: z.enum(taskCategories),
  roomId: uuid.nullish(),
  assetId: uuid.nullish(),
  estimatedMinutes: minutes.nullish(),
});

const updateTaskInput = z
  .object({
    taskId: uuid,
    title: title.optional(),
    description: z.string().trim().max(5000).nullish(),
    category: z.enum(taskCategories).optional(),
    roomId: uuid.nullish(),
    assetId: uuid.nullish(),
    estimatedMinutes: minutes.nullish(),
  })
  .refine((v) => Object.keys(v).length > 1, "Niets om bij te werken");

const listTasksFilter = z.object({
  category: z.enum(taskCategories).optional(),
  roomId: uuid.optional(),
  assetId: uuid.optional(),
  includeArchived: z.boolean().optional(),
});

export async function getTaskOrNull(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"tasks"> | null> {
  return unwrapMaybe(
    await client.from("tasks").select("*").eq("id", taskId).maybeSingle(),
  );
}

export async function getTask(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"tasks">> {
  parseInput(uuid, taskId);
  const task = await getTaskOrNull(client, taskId);
  if (!task)
    throw new DomainError("NOT_FOUND", "Task not found or not accessible");
  return task;
}

export async function createTask(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"tasks">> {
  const p = parseInput(createTaskInput, input);
  const result = await client
    .from("tasks")
    .insert({
      ...(p.id !== undefined ? { id: p.id } : {}),
      household_id: p.householdId,
      title: p.title,
      description: p.description ?? null,
      category: p.category,
      room_id: p.roomId ?? null,
      asset_id: p.assetId ?? null,
      estimated_minutes: p.estimatedMinutes ?? null,
    })
    .select("*")
    .single();

  if (result.error) {
    // Retry with the same client id: the task already exists. Return it if it belongs to the same household.
    if (result.error.code === "23505" && p.id !== undefined) {
      const existing = await getTaskOrNull(client, p.id);
      if (existing && existing.household_id === p.householdId) return existing;
    }
    throw mapDbError(result.error);
  }
  return result.data;
}

export async function listTasks(
  client: HomebuddiClient,
  householdId: string,
  filter: unknown = {},
): Promise<Row<"tasks">[]> {
  parseInput(uuid, householdId);
  const f = parseInput(listTasksFilter, filter);
  let query = client
    .from("tasks")
    .select("*")
    .eq("household_id", householdId)
    .order("title", { ascending: true });
  if (f.category) query = query.eq("category", f.category);
  if (f.roomId) query = query.eq("room_id", f.roomId);
  if (f.assetId) query = query.eq("asset_id", f.assetId);
  if (!f.includeArchived) query = query.is("archived_at", null);
  const result = await query;
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

export async function updateTask(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"tasks">> {
  const p = parseInput(updateTaskInput, input);
  const patch: UpdateRow<"tasks"> = {};
  if (p.title !== undefined) patch.title = p.title;
  if (p.description !== undefined) patch.description = p.description ?? null;
  if (p.category !== undefined) patch.category = p.category;
  if (p.roomId !== undefined) patch.room_id = p.roomId ?? null;
  if (p.assetId !== undefined) patch.asset_id = p.assetId ?? null;
  if (p.estimatedMinutes !== undefined)
    patch.estimated_minutes = p.estimatedMinutes ?? null;

  const result = await client
    .from("tasks")
    .update(patch)
    .eq("id", p.taskId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError("NOT_FOUND", "Task not found or not accessible");
  return row;
}

/** Archives a task. Hard deletion is blocked by the database once a task has history. */
export async function archiveTask(
  client: HomebuddiClient,
  taskId: string,
  now: Date = new Date(),
): Promise<void> {
  parseInput(uuid, taskId);
  const result = await client
    .from("tasks")
    .update({ archived_at: now.toISOString() })
    .eq("id", taskId)
    .is("archived_at", null)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError(
      "NOT_FOUND",
      "Task not found, already archived, or not accessible",
    );
}
