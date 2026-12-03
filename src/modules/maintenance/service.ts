import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import { createTask, listTasks } from "../tasks/service";
import { parseInput, uuid } from "../shared/validation";

const createMaintenanceInput = z
  .object({
    id: uuid.optional(),
    householdId: uuid,
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5000).nullish(),
    assetId: uuid.nullish(),
    roomId: uuid.nullish(),
    estimatedMinutes: z.number().int().min(1).max(1440).nullish(),
  })
  // Maintenance is always about something: an asset (preferred) or at least a room.
  .refine((v) => Boolean(v.assetId) || Boolean(v.roomId), {
    message: "Onderhoud moet aan een toestel of een ruimte gekoppeld zijn",
    path: ["assetId"],
  });

export async function createMaintenanceTask(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"tasks">> {
  const p = parseInput(createMaintenanceInput, input);
  return createTask(client, { ...p, category: "maintenance" });
}

export async function listMaintenanceTasks(
  client: HomebuddiClient,
  householdId: string,
  options: { assetId?: string } = {},
): Promise<Row<"tasks">[]> {
  return listTasks(client, householdId, {
    category: "maintenance",
    ...(options.assetId ? { assetId: options.assetId } : {}),
  });
}
