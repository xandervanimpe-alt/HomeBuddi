import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import {
  DomainError,
  mapDbError,
  unwrap,
  unwrapMaybe,
} from "../../lib/db/errors";
import { isValidTimezone } from "../scheduling";
import { parseInput, uuid } from "../shared/validation";

const householdName = z.string().trim().min(1, "Naam is verplicht").max(120);
const timezone = z.string().refine(isValidTimezone, "Ongeldige IANA-tijdzone");

const createHouseholdInput = z.object({
  name: householdName,
  timezone: timezone.default("Europe/Brussels"),
  /** Client-generated id. Retrying with the same id returns the same household instead of a second one. */
  requestId: uuid.optional(),
});

const updateHouseholdInput = z
  .object({
    householdId: uuid,
    name: householdName.optional(),
    timezone: timezone.optional(),
  })
  .refine(
    (v) => v.name !== undefined || v.timezone !== undefined,
    "Niets om bij te werken",
  );

/** Creates a household owned by the caller. Safe to retry with the same requestId. */
export async function createHousehold(
  client: HomebuddiClient,
  input: unknown,
): Promise<string> {
  const parsed = parseInput(createHouseholdInput, input);
  const result = await client.rpc("create_household", {
    p_name: parsed.name,
    p_timezone: parsed.timezone,
    p_request_id: parsed.requestId,
  });
  return unwrap<string>(result);
}

export async function getHousehold(
  client: HomebuddiClient,
  householdId: string,
): Promise<Row<"households">> {
  parseInput(uuid, householdId);
  const row = unwrapMaybe(
    await client
      .from("households")
      .select("*")
      .eq("id", householdId)
      .maybeSingle(),
  );
  if (!row)
    throw new DomainError("NOT_FOUND", "Household not found or not accessible");
  return row;
}

export async function listMyHouseholds(
  client: HomebuddiClient,
): Promise<Row<"households">[]> {
  const result = await client
    .from("households")
    .select("*")
    .order("created_at", { ascending: true });
  if (result.error) throw mapDbError(result.error);
  return result.data;
}

/** Owners and admins may change the household. For other members the row is invisible to UPDATE. */
export async function updateHousehold(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"households">> {
  const parsed = parseInput(updateHouseholdInput, input);
  const patch: { name?: string; timezone?: string } = {};
  if (parsed.name !== undefined) patch.name = parsed.name;
  if (parsed.timezone !== undefined) patch.timezone = parsed.timezone;

  const result = await client
    .from("households")
    .update(patch)
    .eq("id", parsed.householdId)
    .select("*");
  if (result.error) throw mapDbError(result.error);
  const row = result.data[0];
  if (!row)
    throw new DomainError(
      "NOT_FOUND",
      "Household not found or no permission to change it",
    );
  return row;
}

export async function listMembers(
  client: HomebuddiClient,
  householdId: string,
): Promise<Row<"household_members">[]> {
  parseInput(uuid, householdId);
  const result = await client
    .from("household_members")
    .select("*")
    .eq("household_id", householdId)
    .order("joined_at", { ascending: true });
  if (result.error) throw mapDbError(result.error);
  return result.data;
}
