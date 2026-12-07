// Generated shape of the Supabase schema. Regenerate with `npm run db:types`
// after linking the project (`npx supabase link`); do not edit by hand once generated.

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
      allowed_emails: {
        Row: {
          created_at: string;
          email: string;
        };
        Insert: {
          created_at?: string;
          email: string;
        };
        Update: {
          created_at?: string;
          email?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          color_mode: string;
          created_at: string;
          display_name: string | null;
          theme: string;
          timezone: string;
          user_id: string;
        };
        Insert: {
          color_mode?: string;
          created_at?: string;
          display_name?: string | null;
          theme?: string;
          timezone?: string;
          user_id: string;
        };
        Update: {
          color_mode?: string;
          created_at?: string;
          display_name?: string | null;
          theme?: string;
          timezone?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_allowed: {
        Args: never;
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> =
  PublicSchema["Tables"][T]["Update"];
