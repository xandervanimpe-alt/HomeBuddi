import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Every source file under src/ (not tests). */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

describe("security rules that can be checked statically", () => {
  const files = sourceFiles("src");

  it("no source file references the service role key or its environment variable", () => {
    const offenders = files.filter((f) => {
      const text = readFileSync(f, "utf8");
      return (
        /service_role|SERVICE_ROLE|service-role/i.test(text) &&
        !f.endsWith("database.types.ts")
      );
    });
    expect(offenders).toEqual([]);
  });

  it("no source file reads an environment variable that could leak a secret into the browser bundle", () => {
    const offenders = files.filter((f) =>
      /process\.env\.(?!NEXT_PUBLIC_)/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("the database service functions never write rows without a household_id", () => {
    // Every insert in the services must include a household_id, or be a column-only update of a row
    // that RLS already scoped. This is a coarse check; the database enforces the rest.
    const serviceFiles = files.filter(
      (f) => f.includes("/modules/") && f.endsWith("service.ts"),
    );
    for (const f of serviceFiles) {
      const text = readFileSync(f, "utf8");
      // Look at the 400 characters after each .insert( call; the object literal sits inside that window.
      for (const match of text.matchAll(/\.insert\(/g)) {
        const window = text.slice(match.index, match.index + 400);
        expect(window, `${f} insert without household_id`).toMatch(
          /household_id/,
        );
      }
    }
  });

  it("the example seed contains no credentials or service role references", () => {
    const seed = readFileSync("supabase/seed.sql", "utf8");
    expect(seed).not.toMatch(/service_role|encrypted_password|password/i);
  });
});
