import { createHmac } from "node:crypto";
import { env } from "./env";

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/** Signs an HS256 JWT the way Supabase Auth does: the role claim selects the PostgreSQL role. */
export function signJwt(
  claims: Record<string, unknown>,
  secret: string = env.jwtSecret,
): string {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...claims,
    }),
  );
  const signature = createHmac("sha256", secret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

export function anonKey(): string {
  return signJwt({ role: "anon", iss: "homebuddi-test" });
}

export function userJwt(userId: string): string {
  return signJwt({
    role: "authenticated",
    aud: "authenticated",
    sub: userId,
    iss: "homebuddi-test",
  });
}
