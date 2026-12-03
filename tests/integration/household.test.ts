import { afterAll, describe, expect, it } from "vitest";
import {
  createHousehold,
  getHousehold,
  listMembers,
  listMyHouseholds,
  updateHousehold,
} from "../../src/modules/household";
import { addMember, closeAdminDb, createUser } from "./support/fixtures";
import { expectError } from "./support/assert";
import { randomUUID } from "node:crypto";

afterAll(closeAdminDb);

describe("household service", () => {
  it("registration gives the user one household they own", async () => {
    const alice = await createUser("HH Alice", "Huis Alice");
    const households = await listMyHouseholds(alice.client);
    expect(households).toHaveLength(1);
    expect(households[0]?.name).toBe("Huis Alice");
    expect(households[0]?.timezone).toBe("Europe/Brussels");

    const members = await listMembers(alice.client, alice.householdId);
    expect(members.map((m) => [m.user_id, m.role])).toEqual([
      [alice.id, "owner"],
    ]);
  });

  it("creating a household with the same request id twice returns the same household", async () => {
    const bob = await createUser("HH Bob");
    const requestId = randomUUID();
    const first = await createHousehold(bob.client, {
      name: "Tweede huis",
      requestId,
    });
    const second = await createHousehold(bob.client, {
      name: "Tweede huis",
      requestId,
    });
    expect(second).toBe(first);

    const names = (await listMyHouseholds(bob.client))
      .map((h) => h.name)
      .sort();
    expect(names).toEqual(["HH Bob huis", "Tweede huis"]);
  });

  it("creating a household with an invalid timezone is rejected before it reaches the database", async () => {
    const user = await createUser("HH Tz");
    await expectError(
      createHousehold(user.client, { name: "X", timezone: "Mars/Olympus" }),
      "VALIDATION",
    );
    expect(await listMyHouseholds(user.client)).toHaveLength(1);
  });

  it("the owner can rename the household and change its timezone", async () => {
    const carol = await createUser("HH Carol");
    const updated = await updateHousehold(carol.client, {
      householdId: carol.householdId,
      name: "Huis Carol (verbouwd)",
      timezone: "Europe/Amsterdam",
    });
    expect(updated.name).toBe("Huis Carol (verbouwd)");
    expect(updated.timezone).toBe("Europe/Amsterdam");
  });

  it("an invalid timezone update is rejected by the service validation", async () => {
    const carol = await createUser("HH Carol 2");
    await expectError(
      updateHousehold(carol.client, {
        householdId: carol.householdId,
        timezone: "Nope/Nowhere",
      }),
      "VALIDATION",
    );
  });

  it("a plain member can read the household but cannot change it", async () => {
    const owner = await createUser("HH Owner");
    const member = await createUser("HH Member");
    await addMember(owner.householdId, member.id, "member");

    expect((await getHousehold(member.client, owner.householdId)).id).toBe(
      owner.householdId,
    );
    await expectError(
      updateHousehold(member.client, {
        householdId: owner.householdId,
        name: "Gekaapt",
      }),
      "NOT_FOUND",
    );
    expect((await getHousehold(owner.client, owner.householdId)).name).toBe(
      "HH Owner huis",
    );
  });

  it("an admin can change the household", async () => {
    const owner = await createUser("HH Owner 2");
    const admin = await createUser("HH Admin");
    await addMember(owner.householdId, admin.id, "admin");
    const updated = await updateHousehold(admin.client, {
      householdId: owner.householdId,
      name: "Door admin",
    });
    expect(updated.name).toBe("Door admin");
  });

  it("members of other households cannot see this household or its members", async () => {
    const owner = await createUser("HH Owner 3");
    const outsider = await createUser("HH Outsider");
    await expectError(
      getHousehold(outsider.client, owner.householdId),
      "NOT_FOUND",
    );
    expect(await listMembers(outsider.client, owner.householdId)).toEqual([]);
  });
});
