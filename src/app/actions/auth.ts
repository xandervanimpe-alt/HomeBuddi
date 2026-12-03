"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/action-state";

const email = z
  .string()
  .trim()
  .min(1, "Vul je e-mailadres in")
  .email("Vul een geldig e-mailadres in");
const password = z
  .string()
  .min(8, "Het wachtwoord moet minstens 8 tekens hebben");

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Vul je wachtwoord in"),
});

const registerSchema = z.object({
  displayName: z.string().trim().min(1, "Vul je naam in").max(100),
  householdName: z
    .string()
    .trim()
    .min(1, "Geef je huishouden een naam")
    .max(120),
  email,
  password,
});

/** Reads a string field from a form. Missing fields become an empty string, so validation reports them. */
function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Only relative paths inside the app are allowed as redirect targets, to prevent open redirects. */
function safeNextPath(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/vandaag";
}

export async function signInAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = loginSchema.safeParse({
    email: field(formData, "email"),
    password: field(formData, "password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Onjuist e-mailadres of wachtwoord." };

  redirect(safeNextPath(field(formData, "next")));
}

export async function signUpAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = registerSchema.safeParse({
    displayName: field(formData, "displayName"),
    householdName: field(formData, "householdName"),
    email: field(formData, "email"),
    password: field(formData, "password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const client = await createSupabaseServerClient();
  const { data, error } = await client.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      // Read by the handle_new_user trigger to create the profile and the household.
      data: {
        display_name: parsed.data.displayName,
        household_name: parsed.data.householdName,
      },
    },
  });
  if (error) {
    return {
      error:
        "Registreren is niet gelukt. Controleer je gegevens of probeer het later opnieuw.",
    };
  }

  // With email confirmation enabled there is no session yet; the user confirms first.
  if (!data.session) {
    return {
      success:
        "Je account is aangemaakt. Bevestig je e-mailadres en log daarna in.",
    };
  }
  redirect("/vandaag");
}

export async function signOutAction(): Promise<void> {
  const client = await createSupabaseServerClient();
  await client.auth.signOut();
  redirect("/login");
}
