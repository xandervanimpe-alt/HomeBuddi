// Generated from the local schema with: supabase gen types typescript --db-url <local> --schema public
// Regenerate after every migration. Do not edit by hand.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      assets: {
        Row: {
          archived_at: string | null;
          brand: string | null;
          category: string | null;
          created_at: string;
          household_id: string;
          id: string;
          model: string | null;
          name: string;
          notes: string | null;
          purchase_date: string | null;
          room_id: string | null;
          serial_number: string | null;
          updated_at: string;
          warranty_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          brand?: string | null;
          category?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          model?: string | null;
          name: string;
          notes?: string | null;
          purchase_date?: string | null;
          room_id?: string | null;
          serial_number?: string | null;
          updated_at?: string;
          warranty_until?: string | null;
        };
        Update: {
          archived_at?: string | null;
          brand?: string | null;
          category?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          model?: string | null;
          name?: string;
          notes?: string | null;
          purchase_date?: string | null;
          room_id?: string | null;
          serial_number?: string | null;
          updated_at?: string;
          warranty_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assets_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assets_room_fk";
            columns: ["room_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      household_members: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          joined_at: string;
          role: Database["public"]["Enums"]["household_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["household_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["household_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "household_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      households: {
        Row: {
          created_at: string;
          created_by: string | null;
          creation_request_id: string | null;
          id: string;
          name: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          creation_request_id?: string | null;
          id?: string;
          name: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          creation_request_id?: string | null;
          id?: string;
          name?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "households_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          created_at: string;
          daily_digest_time: string | null;
          email_enabled: boolean;
          household_id: string;
          id: string;
          in_app_enabled: boolean;
          push_enabled: boolean;
          reminder_lead_minutes: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_digest_time?: string | null;
          email_enabled?: boolean;
          household_id: string;
          id?: string;
          in_app_enabled?: boolean;
          push_enabled?: boolean;
          reminder_lead_minutes?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          daily_digest_time?: string | null;
          email_enabled?: boolean;
          household_id?: string;
          id?: string;
          in_app_enabled?: boolean;
          push_enabled?: boolean;
          reminder_lead_minutes?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_preferences_member_fk";
            columns: ["user_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["user_id", "household_id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          household_id: string;
          id: string;
          occurrence_id: string | null;
          read_at: string | null;
          scheduled_for: string;
          sent_at: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          occurrence_id?: string | null;
          read_at?: string | null;
          scheduled_for: string;
          sent_at?: string | null;
          title: string;
          type: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          occurrence_id?: string | null;
          read_at?: string | null;
          scheduled_for?: string;
          sent_at?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["notification_type"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_member_fk";
            columns: ["user_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["user_id", "household_id"];
          },
          {
            foreignKeyName: "notifications_occurrence_fk";
            columns: ["occurrence_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "task_occurrences";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          locale: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          locale?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          locale?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      routine_steps: {
        Row: {
          archived_at: string | null;
          created_at: string;
          explanation: string | null;
          household_id: string;
          id: string;
          position: number;
          task_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          explanation?: string | null;
          household_id: string;
          id?: string;
          position: number;
          task_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          explanation?: string | null;
          household_id?: string;
          id?: string;
          position?: number;
          task_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      step_completions: {
        Row: {
          completed_by: string | null;
          completed_on: string;
          created_at: string;
          household_id: string;
          id: string;
          step_id: string;
          unticked_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          completed_by?: string | null;
          completed_on: string;
          created_at?: string;
          household_id: string;
          id?: string;
          step_id: string;
          unticked_at?: string | null;
        };
        Update: {
          completed_by?: string | null;
          completed_on?: string;
          created_at?: string;
          household_id?: string;
          id?: string;
          step_id?: string;
          unticked_at?: string | null;
        };
        Relationships: [];
      };
      room_supply_items: {
        Row: {
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          position: number;
          room_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          id?: string;
          name: string;
          position?: number;
          room_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          position?: number;
          room_id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          archived_at: string | null;
          icon: string;
          created_at: string;
          floor_label: string | null;
          household_id: string;
          id: string;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          icon?: string;
          created_at?: string;
          floor_label?: string | null;
          household_id: string;
          id?: string;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          icon?: string;
          created_at?: string;
          floor_label?: string | null;
          household_id?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rooms_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      supplies: {
        Row: {
          archived_at: string | null;
          created_at: string;
          household_id: string;
          id: string;
          name: string;
          notes: string | null;
          unit: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          household_id: string;
          id?: string;
          name: string;
          notes?: string | null;
          unit?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          household_id?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          unit?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplies_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
        ];
      };
      task_completions: {
        Row: {
          completed_at: string;
          completed_by: string | null;
          completed_on: string;
          created_at: string;
          household_id: string;
          id: string;
          minutes_spent: number | null;
          notes: string | null;
          occurrence_id: string | null;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string;
          completed_by?: string | null;
          completed_on: string;
          created_at?: string;
          household_id: string;
          id?: string;
          minutes_spent?: number | null;
          notes?: string | null;
          occurrence_id?: string | null;
          task_id: string;
        };
        Update: {
          completed_at?: string;
          completed_by?: string | null;
          completed_on?: string;
          created_at?: string;
          household_id?: string;
          id?: string;
          minutes_spent?: number | null;
          notes?: string | null;
          occurrence_id?: string | null;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_completions_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_completions_member_fk";
            columns: ["completed_by", "household_id"];
            isOneToOne: false;
            referencedRelation: "household_members";
            referencedColumns: ["user_id", "household_id"];
          },
          {
            foreignKeyName: "task_completions_occurrence_fk";
            columns: ["occurrence_id", "task_id"];
            isOneToOne: false;
            referencedRelation: "task_occurrences";
            referencedColumns: ["id", "task_id"];
          },
          {
            foreignKeyName: "task_completions_task_fk";
            columns: ["task_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      task_occurrences: {
        Row: {
          created_at: string;
          due_date: string;
          household_id: string;
          id: string;
          original_due_date: string;
          rescheduled_from_id: string | null;
          schedule_id: string | null;
          status: Database["public"]["Enums"]["occurrence_status"];
          status_changed_at: string;
          task_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_date: string;
          household_id: string;
          id?: string;
          original_due_date: string;
          rescheduled_from_id?: string | null;
          schedule_id?: string | null;
          status?: Database["public"]["Enums"]["occurrence_status"];
          status_changed_at?: string;
          task_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          due_date?: string;
          household_id?: string;
          id?: string;
          original_due_date?: string;
          rescheduled_from_id?: string | null;
          schedule_id?: string | null;
          status?: Database["public"]["Enums"]["occurrence_status"];
          status_changed_at?: string;
          task_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_occurrences_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_occurrences_rescheduled_from_fk";
            columns: ["rescheduled_from_id", "task_id"];
            isOneToOne: false;
            referencedRelation: "task_occurrences";
            referencedColumns: ["id", "task_id"];
          },
          {
            foreignKeyName: "task_occurrences_schedule_fk";
            columns: ["schedule_id", "task_id"];
            isOneToOne: false;
            referencedRelation: "task_schedules";
            referencedColumns: ["id", "task_id"];
          },
          {
            foreignKeyName: "task_occurrences_task_fk";
            columns: ["task_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      task_schedules: {
        Row: {
          created_at: string;
          day_of_month: number | null;
          end_date: string | null;
          ended_at: string | null;
          household_id: string;
          id: string;
          interval_count: number;
          interval_unit: Database["public"]["Enums"]["interval_unit"];
          mode: Database["public"]["Enums"]["schedule_mode"];
          start_date: string;
          task_id: string;
          updated_at: string;
          weekdays: number[] | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          day_of_month?: number | null;
          end_date?: string | null;
          ended_at?: string | null;
          household_id: string;
          id?: string;
          interval_count?: number;
          interval_unit: Database["public"]["Enums"]["interval_unit"];
          mode: Database["public"]["Enums"]["schedule_mode"];
          start_date: string;
          task_id: string;
          updated_at?: string;
          weekdays?: number[] | null;
        };
        Update: {
          created_at?: string;
          day_of_month?: number | null;
          end_date?: string | null;
          ended_at?: string | null;
          household_id?: string;
          id?: string;
          interval_count?: number;
          interval_unit?: Database["public"]["Enums"]["interval_unit"];
          mode?: Database["public"]["Enums"]["schedule_mode"];
          start_date?: string;
          task_id?: string;
          updated_at?: string;
          weekdays?: number[] | null;
        };
        Relationships: [
          {
            foreignKeyName: "task_schedules_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_schedules_task_fk";
            columns: ["task_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      task_supplies: {
        Row: {
          created_at: string;
          household_id: string;
          quantity_note: string | null;
          supply_id: string;
          task_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          household_id: string;
          quantity_note?: string | null;
          supply_id: string;
          task_id: string;
        };
        Update: {
          created_at?: string;
          household_id?: string;
          quantity_note?: string | null;
          supply_id?: string;
          task_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_supplies_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_supplies_supply_fk";
            columns: ["supply_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "supplies";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "task_supplies_task_fk";
            columns: ["task_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
      tasks: {
        Row: {
          routine_type: Database["public"]["Enums"]["routine_type"] | null;
          sort_order: number;
          archived_at: string | null;
          asset_id: string | null;
          category: Database["public"]["Enums"]["task_category"];
          created_at: string;
          created_by: string | null;
          description: string | null;
          estimated_minutes: number | null;
          household_id: string;
          id: string;
          room_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          routine_type?: Database["public"]["Enums"]["routine_type"] | null;
          sort_order?: number;
          archived_at?: string | null;
          asset_id?: string | null;
          category: Database["public"]["Enums"]["task_category"];
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          estimated_minutes?: number | null;
          household_id: string;
          id?: string;
          room_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          routine_type?: Database["public"]["Enums"]["routine_type"] | null;
          sort_order?: number;
          archived_at?: string | null;
          asset_id?: string | null;
          category?: Database["public"]["Enums"]["task_category"];
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          estimated_minutes?: number | null;
          household_id?: string;
          id?: string;
          room_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_asset_fk";
            columns: ["asset_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "assets";
            referencedColumns: ["id", "household_id"];
          },
          {
            foreignKeyName: "tasks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_household_id_fkey";
            columns: ["household_id"];
            isOneToOne: false;
            referencedRelation: "households";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_room_fk";
            columns: ["room_id", "household_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id", "household_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      cancel_occurrence: {
        Args: { p_occurrence_id: string };
        Returns: undefined;
      };
      complete_occurrence: {
        Args: {
          p_completed_at?: string;
          p_minutes_spent?: number;
          p_notes?: string;
          p_occurrence_id: string;
        };
        Returns: string;
      };
      create_household: {
        Args: { p_name: string; p_request_id?: string; p_timezone?: string };
        Returns: string;
      };
      has_household_role: {
        Args: {
          p_household_id: string;
          p_min_role: Database["public"]["Enums"]["household_role"];
        };
        Returns: boolean;
      };
      is_household_member: {
        Args: { p_household_id: string };
        Returns: boolean;
      };
      is_valid_timezone: { Args: { p_tz: string }; Returns: boolean };
      is_valid_weekday_set: { Args: { p_days: number[] }; Returns: boolean };
      replace_task_schedule: {
        Args: {
          p_day_of_month: number;
          p_end_date: string;
          p_interval_count: number;
          p_interval_unit: Database["public"]["Enums"]["interval_unit"];
          p_mode: Database["public"]["Enums"]["schedule_mode"];
          p_start_date: string;
          p_task_id: string;
          p_weekdays: number[];
        };
        Returns: string;
      };
      reschedule_occurrence: {
        Args: { p_new_due_date: string; p_occurrence_id: string };
        Returns: string;
      };
      shares_household_with: { Args: { p_user_id: string }; Returns: boolean };
    };
    Enums: {
      household_role: "owner" | "admin" | "member";
      interval_unit: "day" | "week" | "month" | "year";
      notification_type:
        "occurrence_due" | "occurrence_overdue" | "weekly_summary";
      occurrence_status:
        "scheduled" | "completed" | "skipped" | "rescheduled" | "cancelled";
      routine_type: "daily" | "biweekly";
      schedule_mode: "FIXED" | "AFTER_COMPLETION";
      task_category: "cleaning" | "maintenance" | "routine";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      household_role: ["owner", "admin", "member"],
      interval_unit: ["day", "week", "month", "year"],
      notification_type: [
        "occurrence_due",
        "occurrence_overdue",
        "weekly_summary",
      ],
      occurrence_status: [
        "scheduled",
        "completed",
        "skipped",
        "rescheduled",
        "cancelled",
      ],
      routine_type: ["daily", "biweekly"],
      schedule_mode: ["FIXED", "AFTER_COMPLETION"],
      task_category: ["cleaning", "maintenance", "routine"],
    },
  },
} as const;
