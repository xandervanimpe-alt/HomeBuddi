import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getHousehold,
  listMembers,
  listMyHouseholds,
} from "../../src/modules/household";
import { listRooms } from "../../src/modules/rooms";
import { listAssets } from "../../src/modules/assets";
import { listTasks } from "../../src/modules/tasks";
import {
  getActiveSchedule,
  generateOccurrences,
  listOverdueOccurrences,
} from "../../src/modules/scheduling";
import {
  adminDb,
  clientFor,
  closeAdminDb,
  createUser,
} from "./support/fixtures";
import { dueDatesOf, occurrencesOf } from "./support/queries";

/** The same clock as the planning tests, so the seeded occurrences are deterministic. */
const NOW = new Date("2026-12-02T09:00:00+01:00");
const SEED_SQL = readFileSync(
  join(process.cwd(), "supabase", "seed.sql"),
  "utf8",
);
const DEMO_EMAIL = "gezin.peeters@example.be";

let demoId: string;

beforeAll(async () => {
  const db = await adminDb();
  // Twice on purpose: the seed must be idempotent.
  await db.query(SEED_SQL);
  await db.query(SEED_SQL);
  const { rows } = await db.query<{ id: string }>(
    "select id from auth.users where email = $1",
    [DEMO_EMAIL],
  );
  demoId = rows[0]!.id;
});

afterAll(closeAdminDb);

describe("example household seed", () => {
  it("creates one household for the demo account, owned by it, in Europe/Brussels", async () => {
    const demo = clientFor(demoId);
    const households = await listMyHouseholds(demo);
    expect(households.map((h) => [h.name, h.timezone])).toEqual([
      ["Gezin Peeters", "Europe/Brussels"],
    ]);
    const hh = households[0]!;
    expect((await listMembers(demo, hh.id)).map((m) => m.role)).toEqual([
      "owner",
    ]);
    expect((await getHousehold(demo, hh.id)).id).toBe(hh.id);
  });

  it("seeds the rooms, in order", async () => {
    const demo = clientFor(demoId);
    const hh = (await listMyHouseholds(demo))[0]!;
    expect((await listRooms(demo, hh.id)).map((r) => r.name)).toEqual([
      "Keuken",
      "Woonkamer",
      "Toilet",
      "Gang",
      "Badkamer",
      "Slaapkamer",
      "Berging",
      "Tuin",
    ]);
  });

  it("seeds the appliances and their rooms", async () => {
    const demo = clientFor(demoId);
    const hh = (await listMyHouseholds(demo))[0]!;
    const assets = await listAssets(demo, hh.id);
    expect(assets.map((a) => a.name)).toEqual([
      "Afzuigkap",
      "Droogkast",
      "Gasketel",
      "Vaatwasser",
      "Wasmachine",
    ]);
    expect(assets.find((a) => a.name === "Vaatwasser")?.room_id).not.toBeNull();
  });

  it("seeds 15 tasks across the three categories, each with exactly one active schedule", async () => {
    const demo = clientFor(demoId);
    const hh = (await listMyHouseholds(demo))[0]!;
    const tasks = await listTasks(demo, hh.id);
    expect(tasks).toHaveLength(15);
    const byCategory = tasks.reduce<Record<string, number>>(
      (acc, t) => ({ ...acc, [t.category]: (acc[t.category] ?? 0) + 1 }),
      {},
    );
    expect(byCategory).toEqual({ cleaning: 6, routine: 2, maintenance: 7 });

    for (const task of tasks) {
      const active = await getActiveSchedule(demo, task.id);
      expect(active, `active schedule for ${task.title}`).not.toBeNull();
    }
  });

  it("plans the seeded tasks from 2 December 2026, with the rules the seed describes", async () => {
    const demo = clientFor(demoId);
    const hh = (await listMyHouseholds(demo))[0]!;
    const tasks = await listTasks(demo, hh.id);
    const byTitle = (title: string) => tasks.find((t) => t.title === title)!;

    // Every task is planned for 60 days ahead, once.
    for (const task of tasks) {
      await generateOccurrences(demo, task.id, { now: NOW, horizonDays: 60 });
    }

    // Stofzuigen: Monday and Thursday only.
    const stofzuigen = await dueDatesOf(
      demo,
      byTitle("Stofzuigen woonkamer").id,
    );
    expect(stofzuigen.length).toBeGreaterThan(0);
    for (const d of stofzuigen) {
      expect([1, 4]).toContain(new Date(`${d}T12:00:00Z`).getUTCDay());
    }

    // Bedlinnen: every second Sunday.
    const bed = await dueDatesOf(demo, byTitle("Bedlinnen wassen").id);
    expect(bed.length).toBeGreaterThan(1);
    for (let i = 1; i < bed.length; i++) {
      const days =
        (Date.parse(`${bed[i]}T00:00:00Z`) -
          Date.parse(`${bed[i - 1]}T00:00:00Z`)) /
        86_400_000;
      expect(days).toBe(14);
    }

    // Gasketel and Ramen lappen start outside the 60-day window: nothing is planned yet.
    expect(
      await dueDatesOf(demo, byTitle("Gasketel jaarlijkse onderhoudsbeurt").id),
    ).toEqual([]);
    expect(await dueDatesOf(demo, byTitle("Ramen lappen").id)).toEqual([]);

    // The after-completion filter started in November, so it is already overdue.
    const vaatwasserFilter = byTitle("Vaatwasser filter reinigen");
    const overdue = await listOverdueOccurrences(demo, hh.id, { now: NOW });
    expect(
      overdue
        .filter((o) => o.task_id === vaatwasserFilter.id)
        .map((o) => o.due_date),
    ).toEqual(["2026-11-15"]);

    // The afzuigkap filter starts 10 December: one open occurrence, not overdue.
    const afzuigkap = await occurrencesOf(
      demo,
      byTitle("Afzuigkap filter reinigen").id,
    );
    expect(afzuigkap.map((o) => [o.due_date, o.status])).toEqual([
      ["2026-12-10", "scheduled"],
    ]);
  });

  it("planning the seed again creates nothing", async () => {
    const demo = clientFor(demoId);
    const hh = (await listMyHouseholds(demo))[0]!;
    for (const task of await listTasks(demo, hh.id)) {
      const again = await generateOccurrences(demo, task.id, {
        now: NOW,
        horizonDays: 60,
      });
      expect(again.created, task.title).toBe(0);
    }
  });

  it("a stranger sees none of the example household", async () => {
    const stranger = await createUser("Seed Vreemde");
    const hh = (await listMyHouseholds(clientFor(demoId)))[0]!;
    expect(await listRooms(stranger.client, hh.id)).toEqual([]);
    expect(await listTasks(stranger.client, hh.id)).toEqual([]);
  });

  it("re-running the seed changes nothing", async () => {
    const db = await adminDb();
    const count = async (table: string) =>
      Number((await db.query(`select count(*) from ${table}`)).rows[0]!.count);
    const before = {
      rooms: await count("rooms"),
      tasks: await count("tasks"),
      schedules: await count("task_schedules"),
    };
    await db.query(SEED_SQL);
    const after = {
      rooms: await count("rooms"),
      tasks: await count("tasks"),
      schedules: await count("task_schedules"),
    };
    expect(after).toEqual(before);
  });
});
