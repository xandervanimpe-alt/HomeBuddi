"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { toDutchMessage } from "@/lib/errors-nl";
import { readOptionalInt, readOptionalText, readText } from "@/lib/form-data";
import {
  frequencyKey,
  toScheduleInput,
  type FrequencyChoice,
} from "@/lib/frequency";
import { requireSession } from "@/lib/session";
import {
  completeOccurrence,
  getActiveSchedule,
  setTaskSchedule,
} from "@/modules/scheduling/service";
import { createTask, updateTask } from "@/modules/tasks/service";
import { todayIn } from "@/modules/scheduling/dates";

const uuid = z.uuid({ error: "Ongeldige ruimte" });

const frequencySchema = z.object({
  mode: z.enum(["none", "fixed", "after"]),
  intervalUnit: z.enum(["day", "week", "month", "year"]),
  intervalCount: z.number().int().min(1).max(366),
});

/** Reads the frequency fields of a task form. Invalid values are rejected by the schema. */
function readFrequency(formData: FormData): FrequencyChoice {
  return frequencySchema.parse({
    mode: readText(formData, "frequencyMode") || "none",
    intervalUnit: readText(formData, "intervalUnit") || "week",
    intervalCount:
      readOptionalInt(formData, "intervalCount", 1, 366, "Herhaling") ?? 1,
  });
}

function readTaskFields(formData: FormData) {
  const title = readText(formData, "title");
  const parsedTitle = z
    .string()
    .min(1, "Geef de taak een naam")
    .max(200, "De naam is te lang")
    .parse(title);
  const roomId = readOptionalText(formData, "roomId");
  return {
    title: parsedTitle,
    description: readOptionalText(formData, "description"),
    roomId: roomId === null ? null : uuid.parse(roomId),
    estimatedMinutes: readOptionalInt(
      formData,
      "estimatedMinutes",
      1,
      1440,
      "Duur",
    ),
  };
}

/** Marks one occurrence as done. Retry-safe: completing twice returns the same completion. */
export async function completeTaskAction(
  occurrenceId: string,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const id = z.uuid().parse(occurrenceId);
    await completeOccurrence(session.client, { occurrenceId: id });
    revalidatePath("/", "layout");
    return { success: "Afgerond" };
  } catch (error) {
    return { error: toDutchMessage(error) };
  }
}

export async function createTaskAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const fields = readTaskFields(formData);
    const frequency = readFrequency(formData);
    const today = todayIn(session.household.timezone);

    const task = await createTask(session.client, {
      householdId: session.household.id,
      category: "cleaning",
      ...fields,
    });

    const rule = toScheduleInput(frequency, today);
    if (rule) {
      await setTaskSchedule(session.client, { taskId: task.id, ...rule });
    }

    revalidatePath("/", "layout");
    return { success: "Taak toegevoegd", saved: Date.now() };
  } catch (error) {
    return { error: toDutchMessage(error) };
  }
}

export async function updateTaskAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const taskId = z
      .uuid({ error: "Ongeldige taak" })
      .parse(readText(formData, "taskId"));
    const fields = readTaskFields(formData);
    const frequency = readFrequency(formData);
    const today = todayIn(session.household.timezone);

    await updateTask(session.client, { taskId, ...fields });

    // Only replace the schedule when the frequency actually changed.
    const existing = await getActiveSchedule(session.client, taskId);
    const currentKey = existing
      ? frequencyKey({
          mode: existing.mode === "FIXED" ? "fixed" : "after",
          intervalCount: existing.interval_count,
          intervalUnit: existing.interval_unit,
        })
      : frequencyKey({ mode: "none", intervalCount: 1, intervalUnit: "week" });
    const newKey = frequencyKey(frequency);

    if (newKey !== currentKey) {
      if (frequency.mode === "none") {
        return {
          error:
            "Een bestaande herhaling kan niet worden verwijderd. Kies een andere frequentie.",
        };
      }
      const rule = toScheduleInput(frequency, today);
      if (rule) await setTaskSchedule(session.client, { taskId, ...rule });
    }

    revalidatePath("/", "layout");
    return { success: "Taak opgeslagen", saved: Date.now() };
  } catch (error) {
    return { error: toDutchMessage(error) };
  }
}
