import { afterAll, describe, expect, it } from "vitest";
import {
  createRoom,
  deleteRoom,
  listRooms,
  updateRoom,
} from "../../src/modules/rooms";
import {
  archiveAsset,
  createAsset,
  listAssets,
  updateAsset,
} from "../../src/modules/assets";
import {
  archiveSupply,
  attachSupplyToTask,
  createSupply,
  detachSupplyFromTask,
  listSupplies,
  listTaskSupplies,
} from "../../src/modules/supplies";
import { createTask, getTask } from "../../src/modules/tasks";
import { addMember, closeAdminDb, createUser } from "./support/fixtures";
import { expectError } from "./support/assert";

afterAll(closeAdminDb);

describe("rooms", () => {
  it("creates, lists in order, and renames rooms", async () => {
    const u = await createUser("Rooms A");
    const kitchen = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Keuken",
      sortOrder: 2,
    });
    await createRoom(u.client, {
      householdId: u.householdId,
      name: "Badkamer",
      sortOrder: 1,
    });
    expect(
      (await listRooms(u.client, u.householdId)).map((r) => r.name),
    ).toEqual(["Badkamer", "Keuken"]);

    const renamed = await updateRoom(u.client, {
      roomId: kitchen.id,
      name: "Open keuken",
      floorLabel: "Gelijkvloers",
    });
    expect(renamed.name).toBe("Open keuken");
    expect(renamed.floor_label).toBe("Gelijkvloers");
  });

  it("room names are unique per household, ignoring case", async () => {
    const u = await createUser("Rooms B");
    await createRoom(u.client, { householdId: u.householdId, name: "Keuken" });
    await expectError(
      createRoom(u.client, { householdId: u.householdId, name: "keuken" }),
      "CONFLICT",
    );
  });

  it("a member cannot delete a room, an admin can", async () => {
    const owner = await createUser("Rooms C");
    const member = await createUser("Rooms C member");
    const admin = await createUser("Rooms C admin");
    await addMember(owner.householdId, member.id, "member");
    await addMember(owner.householdId, admin.id, "admin");

    const room = await createRoom(owner.client, {
      householdId: owner.householdId,
      name: "Garage",
    });
    await expectError(deleteRoom(member.client, room.id), "NOT_FOUND");
    expect(
      (await listRooms(owner.client, owner.householdId)).map((r) => r.id),
    ).toContain(room.id);

    await deleteRoom(admin.client, room.id);
    expect(await listRooms(owner.client, owner.householdId)).toEqual([]);
  });

  it("deleting a room keeps its tasks and clears the link", async () => {
    const u = await createUser("Rooms D");
    const admin = await createUser("Rooms D admin");
    await addMember(u.householdId, admin.id, "admin");
    const room = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Zolder",
    });
    const task = await createTask(u.client, {
      householdId: u.householdId,
      title: "Stofzuigen",
      category: "cleaning",
      roomId: room.id,
    });

    await deleteRoom(admin.client, room.id);
    const after = await getTask(u.client, task.id);
    expect(after.room_id).toBeNull();
    expect(after.title).toBe("Stofzuigen");
  });
});

describe("assets", () => {
  it("creates an asset in a room and lists it", async () => {
    const u = await createUser("Assets A");
    const room = await createRoom(u.client, {
      householdId: u.householdId,
      name: "Berging",
    });
    const asset = await createAsset(u.client, {
      householdId: u.householdId,
      roomId: room.id,
      name: "Warmtepomp",
      category: "verwarming",
      purchaseDate: "2024-03-01",
      warrantyUntil: "2029-03-01",
    });
    expect(asset.room_id).toBe(room.id);
    expect(
      (await listAssets(u.client, u.householdId)).map((a) => a.name),
    ).toEqual(["Warmtepomp"]);
  });

  it("a warranty that ends before the purchase is rejected", async () => {
    const u = await createUser("Assets B");
    await expectError(
      createAsset(u.client, {
        householdId: u.householdId,
        name: "Boiler",
        purchaseDate: "2025-01-01",
        warrantyUntil: "2024-01-01",
      }),
      "VALIDATION",
    );
  });

  it("an asset cannot be placed in a room of another household", async () => {
    const alice = await createUser("Assets C");
    const bob = await createUser("Assets C bob");
    const bobRoom = await createRoom(bob.client, {
      householdId: bob.householdId,
      name: "Bobs kamer",
    });
    await expectError(
      createAsset(alice.client, {
        householdId: alice.householdId,
        roomId: bobRoom.id,
        name: "Kast",
      }),
      "VALIDATION",
    );
  });

  it("archiving hides an asset by default and can only happen once", async () => {
    const u = await createUser("Assets D");
    const asset = await createAsset(u.client, {
      householdId: u.householdId,
      name: "Wasmachine",
    });
    await updateAsset(u.client, { assetId: asset.id, brand: "Miele" });
    await archiveAsset(u.client, asset.id);
    expect(await listAssets(u.client, u.householdId)).toEqual([]);
    expect(
      (
        await listAssets(u.client, u.householdId, { includeArchived: true })
      ).map((a) => a.brand),
    ).toEqual(["Miele"]);
    await expectError(archiveAsset(u.client, asset.id), "NOT_FOUND");
  });
});

describe("supplies", () => {
  it("a task can use several supplies, and attaching twice updates the note instead of failing", async () => {
    const u = await createUser("Supplies A");
    const task = await createTask(u.client, {
      householdId: u.householdId,
      title: "Vaatwasser",
      category: "cleaning",
    });
    const tabs = await createSupply(u.client, {
      householdId: u.householdId,
      name: "Vaatwastabletten",
      unit: "stuk",
    });
    const azijn = await createSupply(u.client, {
      householdId: u.householdId,
      name: "Witte azijn",
      unit: "ml",
    });

    await attachSupplyToTask(u.client, {
      taskId: task.id,
      supplyId: tabs.id,
      quantityNote: "1 tablet",
    });
    await attachSupplyToTask(u.client, {
      taskId: task.id,
      supplyId: azijn.id,
      quantityNote: "50 ml",
    });
    await attachSupplyToTask(u.client, {
      taskId: task.id,
      supplyId: tabs.id,
      quantityNote: "2 tabletten",
    });

    const links = await listTaskSupplies(u.client, task.id);
    expect(links).toHaveLength(2);
    expect(links.find((l) => l.supply_id === tabs.id)?.quantity_note).toBe(
      "2 tabletten",
    );
  });

  it("a task cannot use a supply from another household", async () => {
    const alice = await createUser("Supplies B");
    const bob = await createUser("Supplies B bob");
    const task = await createTask(alice.client, {
      householdId: alice.householdId,
      title: "Ramen",
      category: "cleaning",
    });
    const bobSupply = await createSupply(bob.client, {
      householdId: bob.householdId,
      name: "Ontkalker",
    });
    await expectError(
      attachSupplyToTask(alice.client, {
        taskId: task.id,
        supplyId: bobSupply.id,
      }),
      "VALIDATION",
    );
  });

  it("detaching works once; a second detach reports that the link is gone", async () => {
    const u = await createUser("Supplies C");
    const task = await createTask(u.client, {
      householdId: u.householdId,
      title: "Ramen wassen",
      category: "cleaning",
    });
    const s = await createSupply(u.client, {
      householdId: u.householdId,
      name: "Glasreiniger",
    });
    await attachSupplyToTask(u.client, { taskId: task.id, supplyId: s.id });
    await detachSupplyFromTask(u.client, task.id, s.id);
    expect(await listTaskSupplies(u.client, task.id)).toEqual([]);
    await expectError(
      detachSupplyFromTask(u.client, task.id, s.id),
      "NOT_FOUND",
    );
  });

  it("archived supplies are hidden by default", async () => {
    const u = await createUser("Supplies D");
    const s = await createSupply(u.client, {
      householdId: u.householdId,
      name: "Oude spray",
    });
    await archiveSupply(u.client, s.id);
    expect(await listSupplies(u.client, u.householdId)).toEqual([]);
  });
});
