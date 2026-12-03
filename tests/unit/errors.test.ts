import { describe, expect, it } from "vitest";
import { DomainError, mapDbError } from "../../src/lib/db/errors";

describe("mapDbError", () => {
  it.each([
    ["42501", "FORBIDDEN"],
    ["P0002", "NOT_FOUND"],
    ["PGRST116", "NOT_FOUND"],
    ["23505", "CONFLICT"],
    ["23503", "VALIDATION"],
    ["23514", "VALIDATION"],
    ["22023", "INVALID_STATE"],
    ["28000", "UNAUTHENTICATED"],
    ["XX000", "UNKNOWN"],
  ])("maps SQLSTATE %s to %s", (dbCode, expected) => {
    const error = mapDbError({ code: dbCode, message: "x" });
    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe(expected);
    expect(error.dbCode).toBe(dbCode);
  });

  it("maps a missing code to UNKNOWN without losing the message", () => {
    const error = mapDbError({ message: "something odd" });
    expect(error.code).toBe("UNKNOWN");
    expect(error.message).toBe("something odd");
  });
});
