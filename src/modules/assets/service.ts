import { z } from "zod";
import type { HomebuddiClient, Row, UpdateRow } from "../../lib/db/types";
import { DomainError, mapDbError, unwrap } from "../../lib/db/errors";
import { isLocalDate } from "../scheduling";
import { parseInput, uuid } from "../shared/validation";

const optionalText = (max: number) => z.string().trim().max(max).nullish();
const localDate = z
  .string()
  .refine(isLocalDate, "Verwacht een datum als YYYY-MM-DD")
  .nullish();

const createAssetInput = z
  .object({
    householdId: uuid,
    roomId: uuid.nullish(),
    name: z.string().trim().min(1, "Naam is verplicht").max(120),
    category: optionalText(60),
    brand: optionalText(80),
    model: optionalText(80),
    serialNumber: optionalText(80),
    purchaseDate: localDate,
    warrantyUntil: localDate,
    notes: optionalText(5000),
  })
  .refine(
    (v) =>
      !v.warrantyUntil || !v.purchaseDate || v.warrantyUntil >= v.purchaseDate,
    {
      message: "Garantie loopt af voor de aankoopdatum",
      path: ["warrantyUntil"],
    },
  );

const updateAssetInput = z
  .object({
    assetId: uuid,
    roomId: uuid.nullish(),
    name: z.string().trim().min(1).max(120).optional(),
    category: optionalText(60),
    brand: optionalText(80),
    model: optionalText(80),
    serialNumber: optionalText(80),
    purchaseDate: localDate,
    warrantyUntil: localDate,
    notes: optionalText(5000),
  })
  .refine((v) => Object.keys(v).length > 1, "Niets om bij te werken");

export async function createAsset(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"assets">> {
  const p = parseInput(createAssetInput, input);
  const result = await client
    .from("assets")
    .insert({
      household_id: p.householdId,
      room_id: p.roomId ?? null,
      name: p.name,
      category: p.category ?? null,
      brand: p.brand ?? null,
      model: p.model ?? null,
      serial_number: p.serialNumber ?? null,
      purchase_date: p.purchaseDate ?? null,
      warranty_until: p.warrantyUntil ?? null,
      notes: p.notes ?? null,
    })
    .select("*")
    .single();
  return unwrap(result);
}

export async function listAssets(
  client: HomebuddiClient,
  householdId: string,
  options: { includeArchived?: boolean } = {},
): Promise<Row<"assets">[]> {
  parseInput(uuid, householdId);
  let query = client
    .from("assets")
    .select("*")
    .eq("household_id", householdId)
    .order("name", { ascending: true });
  if (!options.includeArchived) query = query.is("archived_at", null);
  const result = await query;
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

export async function updateAsset(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"assets">> {
  const p = parseInput(updateAssetInput, input);
  const patch: UpdateRow<"assets"> = {};
  if (p.roomId !== undefined) patch.room_id = p.roomId ?? null;
  if (p.name !== undefined) patch.name = p.name;
  if (p.category !== undefined) patch.category = p.category ?? null;
  if (p.brand !== undefined) patch.brand = p.brand ?? null;
  if (p.model !== undefined) patch.model = p.model ?? null;
  if (p.serialNumber !== undefined)
    patch.serial_number = p.serialNumber ?? null;
  if (p.purchaseDate !== undefined)
    patch.purchase_date = p.purchaseDate ?? null;
  if (p.warrantyUntil !== undefined)
    patch.warranty_until = p.warrantyUntil ?? null;
  if (p.notes !== undefined) patch.notes = p.notes ?? null;

  const result = await client
    .from("assets")
    .update(patch)
    .eq("id", p.assetId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError("NOT_FOUND", "Asset not found or not accessible");
  return row;
}

/** Archives an asset instead of deleting it, so tasks and their history keep their reference. */
export async function archiveAsset(
  client: HomebuddiClient,
  assetId: string,
  now: Date = new Date(),
): Promise<void> {
  parseInput(uuid, assetId);
  const result = await client
    .from("assets")
    .update({ archived_at: now.toISOString() })
    .eq("id", assetId)
    .is("archived_at", null)
    .select("id");
  if (result.error) throw mapDbError(result.error);
  if (result.data.length === 0)
    throw new DomainError(
      "NOT_FOUND",
      "Asset not found, already archived, or not accessible",
    );
}
