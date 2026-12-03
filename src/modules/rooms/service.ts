import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import { DomainError, mapDbError, unwrap } from "../../lib/db/errors";
import { parseInput, uuid } from "../shared/validation";

const roomName = z.string().trim().min(1, "Naam is verplicht").max(80);

const createRoomInput = z.object({
  householdId: uuid,
  name: roomName,
  floorLabel: z.string().trim().max(30).nullish(),
  sortOrder: z.number().int().min(-1000).max(1000).default(0),
  icon: z.string().trim().min(1).max(40).optional(),
});

const updateRoomInput = z
  .object({
    roomId: uuid,
    name: roomName.optional(),
    floorLabel: z.string().trim().max(30).nullish(),
    sortOrder: z.number().int().min(-1000).max(1000).optional(),
    icon: z.string().trim().min(1).max(40).optional(),
  })
  .refine((v) => Object.keys(v).length > 1, "Niets om bij te werken");

export async function createRoom(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"rooms">> {
  const p = parseInput(createRoomInput, input);
  const result = await client
    .from("rooms")
    .insert({
      household_id: p.householdId,
      name: p.name,
      floor_label: p.floorLabel ?? null,
      sort_order: p.sortOrder,
      ...(p.icon ? { icon: p.icon } : {}),
    })
    .select("*")
    .single();
  return unwrap(result);
}

export async function listRooms(
  client: HomebuddiClient,
  householdId: string,
  options: { includeArchived?: boolean } = {},
): Promise<Row<"rooms">[]> {
  parseInput(uuid, householdId);
  let query = client.from("rooms").select("*").eq("household_id", householdId);
  if (!options.includeArchived) query = query.is("archived_at", null);
  const result = await query
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

/** Archives a room: it leaves the dashboard, but its tasks and history stay linked. Preferred over deleteRoom. */
export async function archiveRoom(
  client: HomebuddiClient,
  roomId: string,
): Promise<Row<"rooms">> {
  parseInput(uuid, roomId);
  const result = await client
    .from("rooms")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", roomId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError("NOT_FOUND", "Room not found or not accessible");
  return row;
}

export async function updateRoom(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"rooms">> {
  const p = parseInput(updateRoomInput, input);
  const patch: {
    name?: string;
    floor_label?: string | null;
    sort_order?: number;
    icon?: string;
  } = {};
  if (p.name !== undefined) patch.name = p.name;
  if (p.icon !== undefined) patch.icon = p.icon;
  if (p.floorLabel !== undefined) patch.floor_label = p.floorLabel ?? null;
  if (p.sortOrder !== undefined) patch.sort_order = p.sortOrder;

  const result = await client
    .from("rooms")
    .update(patch)
    .eq("id", p.roomId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError("NOT_FOUND", "Room not found or not accessible");
  return row;
}

/**
 * Deletes a room. Admins and owners only (RLS). Tasks and assets that pointed to it keep existing; their link is cleared.
 */
export async function deleteRoom(
  client: HomebuddiClient,
  roomId: string,
): Promise<void> {
  parseInput(uuid, roomId);
  const result = await client
    .from("rooms")
    .delete()
    .eq("id", roomId)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError(
      "NOT_FOUND",
      "Room not found or no permission to delete it",
    );
}
