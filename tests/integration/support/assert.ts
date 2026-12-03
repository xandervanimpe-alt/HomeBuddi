import { expect } from "vitest";
import { DomainError, type DomainErrorCode } from "../../../src/lib/db/errors";

/** Asserts that a promise rejects with a DomainError of the given code. Returns the error for further checks. */
export async function expectError(
  promise: Promise<unknown>,
  code: DomainErrorCode,
): Promise<DomainError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught, `expected DomainError ${code}`).toBeInstanceOf(DomainError);
  expect((caught as DomainError).code, (caught as Error).message).toBe(code);
  return caught as DomainError;
}
