import { afterAll, describe, expect, it } from "vitest";
import { listMyHouseholds } from "../../src/modules/household";
import { createHousehold } from "../../src/modules/household";
import { createRoom, listRooms } from "../../src/modules/rooms";
import {
  createTask,
  getTask,
  listTasks,
  updateTask,
} from "../../src/modules/tasks";
import {
  listOccurrences,
  listOverdueOccurrences,
} from "../../src/modules/scheduling";
import { clientFor, closeAdminDb, createUser } from "./support/fixtures";
import { expectError } from "./support/assert";

afterAll(closeAdminDb);

describe("row level security, seen through the service layer", () => {
  it("an anonymous caller cannot read or create anything", async () => {
    const anon = clientFor();
    await expectError(listMyHouseholds(anon), "FORBIDDEN");
    await expectError(createHousehold(anon, { name: "Anoniem" }), "FORBIDDEN");
  });

  it("a user in another household sees no rooms, tasks or occurrences of this household", async () => {
    const owner = await createUser("RLS Owner");
    const outsider = await createUser("RLS Outsider");
    await createRoom(owner.client, {
      householdId: owner.householdId,
      name: "Geheime kamer",
    });
    const task = await createTask(owner.client, {
      householdId: owner.householdId,
      title: "Geheim",
      category: "cleaning",
    });

    expect(await listRooms(outsider.client, owner.householdId)).toEqual([]);
    expect(await listTasks(outsider.client, owner.householdId)).toEqual([]);
    expect(await listOccurrences(outsider.client, owner.householdId)).toEqual(
      [],
    );
    // The household itself is invisible to the outsider, so the lookup reports NOT_FOUND rather than an empty list.
    await expectError(
      listOverdueOccurrences(outsider.client, owner.householdId),
      "NOT_FOUND",
    );
    await expectError(getTask(outsider.client, task.id), "NOT_FOUND");
  });

  it("an outsider cannot write into another household", async () => {
    const owner = await createUser("RLS Owner 2");
    const outsider = await createUser("RLS Outsider 2");
    const task = await createTask(owner.client, {
      householdId: owner.householdId,
      title: "Origineel",
      category: "cleaning",
    });

    await expectError(
      createRoom(outsider.client, {
        householdId: owner.householdId,
        name: "Inbraak",
      }),
      "FORBIDDEN",
    );
    await expectError(
      updateTask(outsider.client, { taskId: task.id, title: "Gekaapt" }),
      "NOT_FOUND",
    );
    expect((await getTask(owner.client, task.id)).title).toBe("Origineel");
  });

  it("a user sees all households they belong to, and only those", async () => {
    const alice = await createUser("RLS Multi");
    const bob = await createUser("RLS Multi bob");
    expect(await listMyHouseholds(alice.client)).toHaveLength(1);
    await createHousehold(alice.client, { name: "Vakantiehuis" });
    const names = (await listMyHouseholds(alice.client))
      .map((h) => h.name)
      .sort();
    expect(names).toEqual(["RLS Multi huis", "Vakantiehuis"]);
    expect(
      (await listMyHouseholds(bob.client)).map((h) => h.name),
    ).not.toContain("Vakantiehuis");
  });
});
