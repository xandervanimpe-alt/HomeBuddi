import { createClient } from "@supabase/supabase-js";
import type { Database, HomebuddiClient } from "./types";

export interface ClientOptions {
  url: string;
  /** The public anon key. Safe for browsers. Row level security still applies to every request. */
  anonKey: string;
  /** The signed-in user's access token. Omit for anonymous access. */
  accessToken?: string;
}

/**
 * Creates a typed client for one caller. Never pass the service role key here:
 * this client runs under the caller's identity and RLS applies to it.
 */
export function createHomebuddiClient(options: ClientOptions): HomebuddiClient {
  return createClient<Database>(options.url, options.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: options.accessToken
        ? { Authorization: `Bearer ${options.accessToken}` }
        : {},
    },
  });
}
