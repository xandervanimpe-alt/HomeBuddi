import { randomUUID } from "node:crypto";
import pg from "pg";
import { createHomebuddiClient } from "../../../src/lib/db/client";
import type { HomebuddiClient } from "../../../src/lib/db/types";
import { env } from "./env";
import { anonKey, userJwt } from "./jwt";

let admin: pg.Client | undefined;

/** Superuser connection for fixtures. The services under test never receive this connection. */
export async function adminDb(): Promise<pg.Client> {
  if (!admin) {
    admin = new pg.Client({ connectionString: env.adminDbUrl });
    await admin.connect();
  }
  return admin;
}

export async function closeAdminDb(): Promise<void> {
  await admin?.end();
  admin = undefined;
}

export function clientFor(userId?: string): HomebuddiClient {
  return createHomebuddiClient({
    url: env.apiUrl,
    anonKey: anonKey(),
    accessToken: userId ? userJwt(userId) : undefined,
  });
}

export interface TestUser {
  id: string;
  /** The household created by the registration trigger, owned by this user. */
  householdId: string;
  client: HomebuddiClient;
}

/** Registers a user the same way Supabase Auth would. The trigger creates the profile and household. */
export async function createUser(
  displayName: string,
  householdName?: string,
): Promise<TestUser> {
  const db = await adminDb();
  const id = randomUUID();
  await db.query(
    "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [
      id,
      `${id}@test.be`,
      JSON.stringify({
        display_name: displayName,
        household_name: householdName ?? `${displayName} huis`,
      }),
    ],
  );
  const { rows } = await db.query<{ id: string }>(
    "select id from public.households where created_by = $1",
    [id],
  );
  const householdId = rows[0]?.id;
  if (!householdId) throw new Error("registration did not create a household");
  return { id, householdId, client: clientFor(id) };
}

/** Adds an existing user to a household with a role. Membership changes are not client-writable, so this is a fixture. */
export async function addMember(
  householdId: string,
  userId: string,
  role: "admin" | "member" = "member",
): Promise<void> {
  const db = await adminDb();
  await db.query(
    "insert into public.household_members (household_id, user_id, role) values ($1, $2, $3)",
    [householdId, userId, role],
  );
}
