"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/action-state";
import { DomainError } from "@/lib/db/errors";
import { toDutchMessage } from "@/lib/errors-nl";
import { readOptionalText, readText } from "@/lib/form-data";
import { requireSession } from "@/lib/session";
import { createRoom } from "@/modules/rooms/service";

export async function createRoomAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await requireSession();
  try {
    const name = z
      .string()
      .min(1, "Geef de ruimte een naam")
      .max(80, "De naam is te lang")
      .parse(readText(formData, "name"));
    const floorLabel = readOptionalText(formData, "floorLabel");

    await createRoom(session.client, {
      householdId: session.household.id,
      name,
      floorLabel,
    });
    revalidatePath("/", "layout");
    return { success: `Ruimte "${name}" toegevoegd`, saved: Date.now() };
  } catch (error) {
    if (error instanceof DomainError && error.code === "CONFLICT") {
      return { error: "Er bestaat al een ruimte met deze naam." };
    }
    return { error: toDutchMessage(error) };
  }
}
