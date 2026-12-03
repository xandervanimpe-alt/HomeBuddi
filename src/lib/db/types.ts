import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type { Database };

/** The typed Supabase client used by every service. Created per request with the caller's token. */
export type HomebuddiClient = SupabaseClient<Database>;

export type TableName = keyof Database["public"]["Tables"];
export type Row<T extends TableName> = Database["public"]["Tables"][T]["Row"];
export type InsertRow<T extends TableName> =
  Database["public"]["Tables"][T]["Insert"];
export type UpdateRow<T extends TableName> =
  Database["public"]["Tables"][T]["Update"];
export type DbEnum<E extends keyof Database["public"]["Enums"]> =
  Database["public"]["Enums"][E];
