/**
 * Public Supabase settings. Both values are safe in the browser: row level security protects the data.
 * The service role key is never read here and must never be added to this module.
 */
export function supabaseConfig(): { url: string; anonKey: string } {
  // Read with literal property names so Next.js can inline them at build time.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Supabase is niet geconfigureerd. Zet NEXT_PUBLIC_SUPABASE_URL en NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return { url, anonKey };
}
