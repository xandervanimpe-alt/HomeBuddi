import { z } from "zod";
import { DomainError } from "../../lib/db/errors";

/**
 * Parses untrusted input at a service boundary. Invalid input becomes a VALIDATION DomainError,
 * so no invalid value reaches the database.
 */
export function parseInput<T extends z.ZodType>(
  schema: T,
  input: unknown,
): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path =
      issue && issue.path.length > 0 ? issue.path.join(".") : "input";
    throw new DomainError(
      "VALIDATION",
      `${path}: ${issue?.message ?? "invalid"}`,
    );
  }
  return result.data;
}

export const uuid = z.uuid({ error: "Ongeldig id" });
