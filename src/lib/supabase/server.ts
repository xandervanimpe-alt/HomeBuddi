import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database, HomebuddiClient } from "@/lib/db/types";
import { supabaseConfig } from "./config";

/**
 * A Supabase client for Server Components, Server Actions and Route Handlers.
 * It runs as the signed-in user (session cookie), so RLS applies to every query.
 */
export async function createSupabaseServerClient(): Promise<HomebuddiClient> {
  const { url, anonKey } = supabaseConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only. The proxy refreshes the session.
        }
      },
    },
  });
}
