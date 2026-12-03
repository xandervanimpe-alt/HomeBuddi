import { afterAll, describe, expect, it } from "vitest";
import { listMyHouseholds } from "../../src/modules/household/service";
import { clientFor, closeAdminDb, createUser } from "./support/fixtures";

afterAll(closeAdminDb);

describe("test infrastructure", () => {
  it("a signed-in user sees exactly their own household through the Supabase client", async () => {
    const alice = await createUser("Smoke Alice", "Smoke huis");
    const households = await listMyHouseholds(alice.client);
    expect(households.map((h) => h.name)).toEqual(["Smoke huis"]);
  });

  it("an anonymous client cannot read household data", async () => {
    const anon = clientFor();
    const result = await anon.from("households").select("*");
    expect(result.error?.code).toBe("42501");
  });
});
