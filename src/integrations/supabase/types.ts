export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      allocations: {
        Row: {
          created_at: string
          end_date: string
          id: string
<<<<<<< HEAD
          field_worker_id: string
=======
          painter_id: string
>>>>>>> origin/dev
          region_id: string
          se_id: string | null
          start_date: string
          zsm_id: string | null
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
<<<<<<< HEAD
          field_worker_id: string
=======
          painter_id: string
>>>>>>> origin/dev
          region_id: string
          se_id?: string | null
          start_date: string
          zsm_id?: string | null
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
<<<<<<< HEAD
          field_worker_id?: string
=======
          painter_id?: string
>>>>>>> origin/dev
          region_id?: string
          se_id?: string | null
          start_date?: string
          zsm_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "allocations_region_id_fkey"
            columns: ["region_id"]
            isOneToOne: false
            referencedRelation: "regions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string | null
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id?: string
        }
        Relationships: []
      }
      budget_entries: {
        Row: {
          amount: number
          created_at: string
          description: string
          entry_date: string
          entry_type: string
          id: string
<<<<<<< HEAD
          field_worker_id: string
          field_worker_project_id: string
=======
          painter_id: string
          painter_project_id: string
>>>>>>> origin/dev
        }
        Insert: {
          amount: number
          created_at?: string
          description: string
          entry_date?: string
          entry_type: string
          id?: string
<<<<<<< HEAD
          field_worker_id: string
          field_worker_project_id: string
=======
          painter_id: string
          painter_project_id: string
>>>>>>> origin/dev
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          entry_date?: string
          entry_type?: string
          id?: string
<<<<<<< HEAD
          field_worker_id?: string
          field_worker_project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_entries_field_worker_project_id_fkey"
            columns: ["field_worker_project_id"]
            isOneToOne: false
            referencedRelation: "field_worker_projects"
=======
          painter_id?: string
          painter_project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_entries_painter_project_id_fkey"
            columns: ["painter_project_id"]
            isOneToOne: false
            referencedRelation: "painter_projects"
>>>>>>> origin/dev
            referencedColumns: ["id"]
          },
        ]
      }
<<<<<<< HEAD
      field_worker_projects: {
=======
      painter_projects: {
>>>>>>> origin/dev
        Row: {
          area_name: string | null
          county: string
          created_at: string
          id: string
          is_active: boolean
          location_name: string
          name: string
<<<<<<< HEAD
          field_worker_id: string
=======
          painter_id: string
>>>>>>> origin/dev
          rate_per_sqft: number | null
          se_name: string | null
          site_name: string | null
          ward: string | null
          zsm_name: string | null
        }
        Insert: {
          area_name?: string | null
          county?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_name: string
          name: string
<<<<<<< HEAD
          field_worker_id: string
=======
          painter_id: string
>>>>>>> origin/dev
          rate_per_sqft?: number | null
          se_name?: string | null
          site_name?: string | null
          ward?: string | null
          zsm_name?: string | null
        }
        Update: {
          area_name?: string | null
          county?: string
          created_at?: string
          id?: string
          is_active?: boolean
          location_name?: string
          name?: string
<<<<<<< HEAD
          field_worker_id?: string
=======
          painter_id?: string
>>>>>>> origin/dev
          rate_per_sqft?: number | null
          se_name?: string | null
          site_name?: string | null
          ward?: string | null
          zsm_name?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          full_name: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          client_name: string
          created_at: string
          id: string
          name: string
        }
        Insert: {
          client_name: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          client_name?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      regions: {
        Row: {
          country: string
          county: string | null
          created_at: string
          id: string
          name: string
          project_id: string
        }
        Insert: {
          country?: string
          county?: string | null
          created_at?: string
          id?: string
          name: string
          project_id: string
        }
        Update: {
          country?: string
          county?: string | null
          created_at?: string
          id?: string
          name?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "regions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      report_flags: {
        Row: {
          created_at: string
          flagged_by: string
          fraud_type: string | null
          id: string
          reason: string
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          submission_id: string
        }
        Insert: {
          created_at?: string
          flagged_by: string
          fraud_type?: string | null
          id?: string
          reason: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          submission_id: string
        }
        Update: {
          created_at?: string
          flagged_by?: string
          fraud_type?: string | null
          id?: string
          reason?: string
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_flags_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          after_photo_hash: string | null
          after_photo_url: string | null
          allocation_id: string | null
          before_photo_hash: string | null
          before_photo_url: string | null
          captured_at: string | null
          created_at: string
          entry_number: number
          height_ft: number | null
          id: string
          latitude: number | null
          length_ft: number | null
          location_name: string | null
          longitude: number | null
<<<<<<< HEAD
          field_worker_id: string
          field_worker_project_id: string | null
=======
          painter_id: string
          painter_project_id: string | null
>>>>>>> origin/dev
          shop_name: string
          shop_phone: string | null
          sq_feet: number
          status: string
          submitted_at: string | null
        }
        Insert: {
          after_photo_hash?: string | null
          after_photo_url?: string | null
          allocation_id?: string | null
          before_photo_hash?: string | null
          before_photo_url?: string | null
          captured_at?: string | null
          created_at?: string
          entry_number?: number
          height_ft?: number | null
          id?: string
          latitude?: number | null
          length_ft?: number | null
          location_name?: string | null
          longitude?: number | null
<<<<<<< HEAD
          field_worker_id: string
          field_worker_project_id?: string | null
=======
          painter_id: string
          painter_project_id?: string | null
>>>>>>> origin/dev
          shop_name: string
          shop_phone?: string | null
          sq_feet?: number
          status?: string
          submitted_at?: string | null
        }
        Update: {
          after_photo_hash?: string | null
          after_photo_url?: string | null
          allocation_id?: string | null
          before_photo_hash?: string | null
          before_photo_url?: string | null
          captured_at?: string | null
          created_at?: string
          entry_number?: number
          height_ft?: number | null
          id?: string
          latitude?: number | null
          length_ft?: number | null
          location_name?: string | null
          longitude?: number | null
<<<<<<< HEAD
          field_worker_id?: string
          field_worker_project_id?: string | null
=======
          painter_id?: string
          painter_project_id?: string | null
>>>>>>> origin/dev
          shop_name?: string
          shop_phone?: string | null
          sq_feet?: number
          status?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "allocations"
            referencedColumns: ["id"]
          },
          {
<<<<<<< HEAD
            foreignKeyName: "submissions_field_worker_project_id_fkey"
            columns: ["field_worker_project_id"]
            isOneToOne: false
            referencedRelation: "field_worker_projects"
=======
            foreignKeyName: "submissions_painter_project_id_fkey"
            columns: ["painter_project_id"]
            isOneToOne: false
            referencedRelation: "painter_projects"
>>>>>>> origin/dev
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_reports: {
        Row: {
          allocation_id: string
          created_at: string
          id: string
          se_signed_photo_url: string | null
          status: string
          total_sq_feet: number | null
          week_end: string
          week_start: string
          zsm_signed_photo_url: string | null
        }
        Insert: {
          allocation_id: string
          created_at?: string
          id?: string
          se_signed_photo_url?: string | null
          status?: string
          total_sq_feet?: number | null
          week_end: string
          week_start: string
          zsm_signed_photo_url?: string | null
        }
        Update: {
          allocation_id?: string
          created_at?: string
          id?: string
          se_signed_photo_url?: string | null
          status?: string
          total_sq_feet?: number | null
          week_end?: string
          week_start?: string
          zsm_signed_photo_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "weekly_reports_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: false
            referencedRelation: "allocations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
<<<<<<< HEAD
      admin_find_field_worker_email: {
=======
      admin_find_painter_email: {
>>>>>>> origin/dev
        Args: { _search: string }
        Returns: {
          email: string
          full_name: string
          phone: string
          user_id: string
        }[]
      }
      delete_project_with_submissions: {
        Args: { _project_id: string }
        Returns: undefined
      }
      find_account_by_phone: {
        Args: { _phone: string }
        Returns: {
          masked_email: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "field_worker" | "admin" | "supervisor" | "manager" | "auditor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["field_worker", "admin", "supervisor", "manager", "auditor"],
    },
  },
} as const
