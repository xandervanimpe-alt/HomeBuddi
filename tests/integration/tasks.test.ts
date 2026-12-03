import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  archiveTask,
  createTask,
  getTask,
  listTasks,
  updateTask,
} from "../../src/modules/tasks";
import {
  createCleaningTask,
  listCleaningTasks,
} from "../../src/modules/cleaning";
import {
  createMaintenanceTask,
  listMaintenanceTasks,
} from "../../src/modules/maintenance";
import { createRoom } from "../../src/modules/rooms";
import { createAsset } from "../../src/modules/assets";
import { closeAdminDb, createUser } from "./support/fixtures";
import { expectError } from "./support/assert";

afterAll(closeAdminDb);

describe("tasks", () => {
  it("a client-generated id makes creation retry-safe", async () => {
    const u = await createUser("Tasks A");
    const id = randomUUID();
    const first = await createTask(u.client, {
      id,
      householdId: u.householdId,
      title: "Ramen",
      category: "cleaning",
    });
    const retry = await createTask(u.client, {
      id,
      householdId: u.householdId,
      title: "Ramen",
      category: "cleaning",
    });
    expect(retry.id).toBe(first.id);
    expect(await listTasks(u.client, u.householdId)).toHaveLength(1);
  });

  it("a client id that belongs to another household is a conflict, not a silent reuse, and reveals nothing", async () => {
    const alice = await createUser("Tasks B");
    const bob = await createUser("Tasks B bob");
    const id = randomUUID();
    await createTask(alice.client, {
      id,
      householdId: alice.householdId,
      title: "Van Alice",
      category: "cleaning",
    });
    await expectError(
      createTask(bob.client, {
        id,
        householdId: bob.householdId,
        title: "Van Bob",
        category: "cleaning",
      }),
      "CONFLICT",
    );
    expect(
      (await listTasks(alice.client, alice.householdId)).map((t) => t.title),
    ).toEqual(["Van Alice"]);
  });

  it("a task cannot be created in a household you do not belong to", async () => {
    const alice = await createUser("Tasks C");
    const bob = await createUser("Tasks C bob");
    await expectError(
      createTask(bob.client, {
        householdId: alice.householdId,
        title: "Inbraak",
        category: "routine",
      }),
      "FORBIDDEN",
    );
  });

  it("lists by category and hides archived tasks by default", async () => {
    const u = await createUser("Tasks D");
    await createTask(u.client, {
      householdId: u.householdId,
      title: "Stofzuigen",
      category: "cleaning",
    });
    const gone = await createTask(u.client, {
      householdId: u.householdId,
      title: "Oud",
      category: "cleaning",
    });
    await createTask(u.client, {
      householdId: u.householdId,
      title: "Filter",
      category: "maintenance",
    });
    await archiveTask(u.client, gone.id);

    expect(
      (await listTasks(u.client, u.householdId, { category: "cleaning" })).map(
        (t) => t.title,
      ),
    ).toEqual(["Stofzuigen"]);
    expect(
      (
        await listTasks(u.client, u.householdId, {
          category: "cleaning",
          includeArchived: true,
        })
      )
        .map((t) => t.title)
        .sort(),
    ).toEqual(["Oud", "Stofzuigen"]);
  });

  it("archiving is possible once; a second archive reports nothing to archive", async () => {
    const u = await createUser("Tasks E");
    const t = await createTask(u.client, {
      householdId: u.householdId,
      title: "Ramen",
      category: "cleaning",
    });
    await archiveTask(u.client, t.id);
    await expectError(archiveTask(u.client, t.id), "NOT_FOUND");
  });

  it("updating can clear the room link", async () => {
    const u = await createUser("Tasks F");
    const room = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Hal",
    });
    const t = await createTask(u.client, {
      householdId: u.householdId,
      title: "Vegen",
      category: "cleaning",
      roomId: room.id,
    });
    const updated = await updateTask(u.client, {
      taskId: t.id,
      roomId: null,
      estimatedMinutes: 15,
    });
    expect(updated.room_id).toBeNull();
    expect(updated.estimated_minutes).toBe(15);
  });

  it("an invalid estimate is rejected before the database", async () => {
    const u = await createUser("Tasks G");
    await expectError(
      createTask(u.client, {
        householdId: u.householdId,
        title: "X",
        category: "cleaning",
        estimatedMinutes: 0,
      }),
      "VALIDATION",
    );
  });
});

describe("cleaning and maintenance", () => {
  it("cleaning tasks are listed by room", async () => {
    const u = await createUser("Clean A");
    const keuken = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Keuken",
    });
    const badkamer = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Badkamer",
    });
    await createCleaningTask(u.client, {
      householdId: u.householdId,
      title: "Aanrecht",
      roomId: keuken.id,
    });
    await createCleaningTask(u.client, {
      householdId: u.householdId,
      title: "Douche",
      roomId: badkamer.id,
    });
    expect(
      (
        await listCleaningTasks(u.client, u.householdId, { roomId: keuken.id })
      ).map((t) => t.title),
    ).toEqual(["Aanrecht"]);
    expect(
      (await listCleaningTasks(u.client, u.householdId)).map((t) => t.category),
    ).toEqual(["cleaning", "cleaning"]);
  });

  it("maintenance must be linked to an asset or a room", async () => {
    const u = await createUser("Maint A");
    await expectError(
      createMaintenanceTask(u.client, {
        householdId: u.householdId,
        title: "Losse kraan",
      }),
      "VALIDATION",
    );
  });

  it("maintenance tasks can be listed per asset", async () => {
    const u = await createUser("Maint B");
    const asset = await createAsset(u.client, {
      householdId: u.householdId,
      name: "Verwarmingsketel",
    });
    const other = await createAsset(u.client, {
      householdId: u.householdId,
      name: "Droogkast",
    });
    const t = await createMaintenanceTask(u.client, {
      householdId: u.householdId,
      title: "Jaarlijkse keuring",
      assetId: asset.id,
    });
    await createMaintenanceTask(u.client, {
      householdId: u.householdId,
      title: "Filter",
      assetId: other.id,
    });
    expect(
      (
        await listMaintenanceTasks(u.client, u.householdId, {
          assetId: asset.id,
        })
      ).map((x) => x.id),
    ).toEqual([t.id]);
    expect((await getTask(u.client, t.id)).category).toBe("maintenance");
  });
});
