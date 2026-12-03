import { redirect } from "next/navigation";
import type { HomebuddiClient, Row } from "./db/types";
import { DomainError } from "./db/errors";
import { listMyHouseholds } from "@/modules/household/service";
import { createSupabaseServerClient } from "./supabase/server";

export interface Session {
  client: HomebuddiClient;
  userId: string;
  household: Row<"households">;
}

/**
 * Returns the signed-in user and their household, or redirects to /login.
 * Registration creates the household (see handle_new_user), so every signed-in user has one.
 * Only the first household is used for now; household switching comes with the settings stage.
 */
export async function requireSession(): Promise<Session> {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");

  const households = await listMyHouseholds(client);
  const household = households[0];
  if (!household) {
    throw new DomainError(
      "FORBIDDEN",
      "Er is geen huishouden gekoppeld aan dit account.",
    );
  }
  return { client, userId: user.id, household };
}
