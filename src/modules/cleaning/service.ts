import { z } from "zod";
import type { HomebuddiClient, Row } from "../../lib/db/types";
import { createTask, listTasks } from "../tasks/service";
import { parseInput, uuid } from "../shared/validation";

const createCleaningInput = z.object({
  id: uuid.optional(),
  householdId: uuid,
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullish(),
  roomId: uuid.nullish(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullish(),
});

/** A cleaning task is a task in the cleaning category. It is usually linked to a room. */
export async function createCleaningTask(
  client: HomebuddiClient,
  input: unknown,
): Promise<Row<"tasks">> {
  const p = parseInput(createCleaningInput, input);
  return createTask(client, { ...p, category: "cleaning" });
}

export async function listCleaningTasks(
  client: HomebuddiClient,
  householdId: string,
  options: { roomId?: string } = {},
): Promise<Row<"tasks">[]> {
  return listTasks(client, householdId, {
    category: "cleaning",
    ...(options.roomId ? { roomId: options.roomId } : {}),
  });
}
