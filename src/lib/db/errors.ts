import type {
  PostgrestMaybeSingleResponse,
  PostgrestSingleResponse,
} from "@supabase/supabase-js";

/**
 * Domain errors for the service layer. Callers branch on `code`, never on raw Postgres messages.
 * The mapping below is the only place that knows about SQLSTATE codes.
 */
export type DomainErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION"
  | "INVALID_STATE"
  | "UNKNOWN";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly dbCode: string | undefined;

  constructor(code: DomainErrorCode, message: string, dbCode?: string) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.dbCode = dbCode;
  }
}

export interface PgErrorLike {
  code?: string | null;
  message: string;
  details?: string | null;
  hint?: string | null;
}

export function mapDbError(error: PgErrorLike): DomainError {
  const code = error.code ?? "";
  const message = error.message;

  switch (code) {
    case "28000":
      return new DomainError("UNAUTHENTICATED", message, code);
    case "42501":
      // Row level security rejected the write, or the role lacks the privilege.
      return new DomainError("FORBIDDEN", message, code);
    case "P0002":
    case "PGRST116": // PostgREST: single() found no row (also what RLS produces for invisible rows)
      return new DomainError("NOT_FOUND", message, code);
    case "23505":
      return new DomainError("CONFLICT", message, code);
    case "23503": // foreign key: references a row that does not exist or belongs to another household
    case "23514": // check constraint: an invalid combination of values
      return new DomainError("VALIDATION", message, code);
    case "22023": // invalid parameter value, used for invalid state transitions
      return new DomainError("INVALID_STATE", message, code);
    default:
      if (code === "PGRST301" || code === "PGRST302") {
        return new DomainError("UNAUTHENTICATED", message, code);
      }
      return new DomainError("UNKNOWN", message, code || undefined);
  }
}

/** Unwraps a `.single()` or RPC result, throwing a DomainError on failure. */
export function unwrap<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) {
    throw mapDbError(result.error);
  }
  return result.data;
}

/** Like unwrap, for `.maybeSingle()`: a missing row is a valid answer and returns null. */
export function unwrapMaybe<T>(
  result: PostgrestMaybeSingleResponse<T>,
): T | null {
  if (result.error) {
    throw mapDbError(result.error);
  }
  return result.data;
}

export function throwIfError(result: { error: PgErrorLike | null }): void {
  if (result.error) {
    throw mapDbError(result.error);
  }
}
