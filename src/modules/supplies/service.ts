import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import { DomainError, mapDbError, unwrap } from "../../lib/db/errors";
import { parseInput, uuid } from "../shared/validation";
import { getTask } from "../tasks/service";

const createSupplyInput = z.object({
  householdId: uuid,
  name: z.string().trim().min(1, "Naam is verplicht").max(120),
  unit: z.string().trim().max(30).nullish(),
  notes: z.string().trim().max(2000).nullish(),
});

export async function createSupply(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"supplies">> {
  const p = parseInput(createSupplyInput, input);
  const result = await client
    .from("supplies")
    .insert({
      household_id: p.householdId,
      name: p.name,
      unit: p.unit ?? null,
      notes: p.notes ?? null,
    })
    .select("*")
    .single();
  return unwrap(result);
}

export async function listSupplies(
  client: HomebuddiClient,
  householdId: string,
  options: { includeArchived?: boolean } = {},
): Promise<Row<"supplies">[]> {
  parseInput(uuid, householdId);
  let query = client
    .from("supplies")
    .select("*")
    .eq("household_id", householdId)
    .order("name", { ascending: true });
  if (!options.includeArchived) query = query.is("archived_at", null);
  const result = await query;
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

export async function archiveSupply(
  client: HomebuddiClient,
  supplyId: string,
  now: Date = new Date(),
): Promise<void> {
  parseInput(uuid, supplyId);
  const result = await client
    .from("supplies")
    .update({ archived_at: now.toISOString() })
    .eq("id", supplyId)
    .is("archived_at", null)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError(
      "NOT_FOUND",
      "Supply not found, already archived, or not accessible",
    );
}

const attachInput = z.object({
  taskId: uuid,
  supplyId: uuid,
  quantityNote: z.string().trim().max(200).nullish(),
});

/**
 * Links a supply to a task. Attaching twice updates the note instead of failing (idempotent).
 * The database rejects a supply from another household.
 */
export async function attachSupplyToTask(
  client: HomebuddiClient,
  input: unknown,
): Promise<void> {
  const p = parseInput(attachInput, input);
  const task = await getTask(client, p.taskId);
  const result = await client.from("task_supplies").upsert(
    {
      household_id: task.household_id,
      task_id: p.taskId,
      supply_id: p.supplyId,
      quantity_note: p.quantityNote ?? null,
    },
    { onConflict: "task_id,supply_id" },
  );
  if (result.error) throw mapDbError(result.error);
}

export async function detachSupplyFromTask(
  client: HomebuddiClient,
  taskId: string,
  supplyId: string,
): Promise<void> {
  parseInput(uuid, taskId);
  parseInput(uuid, supplyId);
  const result = await client
    .from("task_supplies")
    .delete()
    .eq("task_id", taskId)
    .eq("supply_id", supplyId)
    .select("task_id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError("NOT_FOUND", "Supply is not linked to this task");
}

export async function listTaskSupplies(
  client: HomebuddiClient,
  taskId: string,
): Promise<Row<"task_supplies">[]> {
  parseInput(uuid, taskId);
  const result = await client
    .from("task_supplies")
    .select("*")
    .eq("task_id", taskId);
  if (result.error) throw mapDbError(result.error);
  return result.data;
}
