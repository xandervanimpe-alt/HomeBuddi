import { z } from "zod";

/** Reads a form field as a trimmed string. Missing fields become an empty string. */
export function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Reads an optional form field: an empty value becomes null. */
export function readOptionalText(
  formData: FormData,
  key: string,
): string | null {
  const value = readText(formData, key);
  return value === "" ? null : value;
}

/** Reads an optional whole number. Empty means null; anything else must be an integer in range. */
export function readOptionalInt(
  formData: FormData,
  key: string,
  min: number,
  max: number,
  label: string,
): number | null {
  const raw = readText(formData, key);
  if (raw === "") return null;
  const parsed = z.coerce
    .number()
    .int(`${label} moet een geheel getal zijn`)
    .min(min, `${label} is te klein`)
    .max(max, `${label} is te groot`)
    .safeParse(raw);
  if (!parsed.success) throw parsed.error;
  return parsed.data;
}
