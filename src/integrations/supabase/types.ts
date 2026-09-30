export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      allocations: {
        Row: {
          created_at: string
          end_date: string | null
          field_worker_id: string
          id: string
          manager_id: string | null
          project_id: string
          start_date: string | null
          status: string
          supervisor_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date?: string | null
          field_worker_id: string
          id?: string
          manager_id?: string | null
          project_id: string
          start_date?: string | null
          status?: string
          supervisor_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          field_worker_id?: string
          id?: string
          manager_id?: string | null
          project_id?: string
          start_date?: string | null
          status?: string
          supervisor_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "allocations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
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
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      budget_entries: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          entry_date: string
          entry_type: string
          field_worker_id: string | null
          field_worker_project_id: string | null
          id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          description?: string | null
          entry_date?: string
          entry_type: string
          field_worker_id?: string | null
          field_worker_project_id?: string | null
          id?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          entry_date?: string
          entry_type?: string
          field_worker_id?: string | null
          field_worker_project_id?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "budget_entries_field_worker_project_id_fkey"
            columns: ["field_worker_project_id"]
            isOneToOne: false
            referencedRelation: "field_worker_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      client_events: {
        Row: {
          app_version: string | null
          context: Json
          event: string
          id: string
          level: string
          message: string | null
          occurred_at: string
          received_at: string
          session_id: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          app_version?: string | null
          context?: Json
          event: string
          id?: string
          level: string
          message?: string | null
          occurred_at: string
          received_at?: string
          session_id: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          app_version?: string | null
          context?: Json
          event?: string
          id?: string
          level?: string
          message?: string | null
          occurred_at?: string
          received_at?: string
          session_id?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      field_worker_projects: {
        Row: {
          county: string | null
          created_at: string
          field_worker_id: string
          id: string
          is_active: boolean | null
          manager_name: string | null
          name: string
          rate_per_sqft: number | null
          site_name: string | null
          subcounty: string | null
          supervisor_name: string | null
          ward: string | null
        }
        Insert: {
          county?: string | null
          created_at?: string
          field_worker_id: string
          id?: string
          is_active?: boolean | null
          manager_name?: string | null
          name: string
          rate_per_sqft?: number | null
          site_name?: string | null
          subcounty?: string | null
          supervisor_name?: string | null
          ward?: string | null
        }
        Update: {
          county?: string | null
          created_at?: string
          field_worker_id?: string
          id?: string
          is_active?: boolean | null
          manager_name?: string | null
          name?: string
          rate_per_sqft?: number | null
          site_name?: string | null
          subcounty?: string | null
          supervisor_name?: string | null
          ward?: string | null
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          logo_url: string | null
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          logo_url?: string | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          logo_url?: string | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          first_name: string
          full_name: string | null
          id: string
          last_name: string | null
          nickname: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          first_name: string
          full_name?: string | null
          id?: string
          last_name?: string | null
          nickname?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          first_name?: string
          full_name?: string | null
          id?: string
          last_name?: string | null
          nickname?: string | null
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
          status: string
        }
        Insert: {
          client_name: string
          created_at?: string
          id?: string
          name: string
          status?: string
        }
        Update: {
          client_name?: string
          created_at?: string
          id?: string
          name?: string
          status?: string
        }
        Relationships: []
      }
      regions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      report_flags: {
        Row: {
          created_at: string
          flagged_by: string | null
          fraud_type: string
          id: string
          reason: string | null
          resolution: string | null
          resolved_at: string | null
          resolved_by: string | null
          submission_id: string
        }
        Insert: {
          created_at?: string
          flagged_by?: string | null
          fraud_type: string
          id?: string
          reason?: string | null
          resolution?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          submission_id: string
        }
        Update: {
          created_at?: string
          flagged_by?: string | null
          fraud_type?: string
          id?: string
          reason?: string | null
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
      submission_audit: {
        Row: {
          action: string
          actor_id: string | null
          changed_fields: Json | null
          id: number
          new_values: Json | null
          occurred_at: string
          old_values: Json | null
          submission_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          changed_fields?: Json | null
          id?: number
          new_values?: Json | null
          occurred_at?: string
          old_values?: Json | null
          submission_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changed_fields?: Json | null
          id?: number
          new_values?: Json | null
          occurred_at?: string
          old_values?: Json | null
          submission_id?: string
        }
        Relationships: []
      }
      submissions: {
        Row: {
          after_photo_client_hash: string | null
          after_photo_hash: string | null
          after_photo_url: string | null
          allocation_id: string | null
          before_photo_client_hash: string | null
          before_photo_hash: string | null
          before_photo_url: string | null
          captured_at: string | null
          created_at: string
          entry_number: number | null
          field_worker_id: string
          field_worker_project_id: string | null
          gps_accuracy_m: number | null
          height_ft: number | null
          id: string
          latitude: number | null
          length_ft: number | null
          location_imprecise: boolean | null
          location_name: string | null
          longitude: number | null
          photo_hash_mismatch: boolean
          server_received_at: string | null
          shop_name: string | null
          shop_phone: string | null
          sq_feet: number | null
          status: string
          submitted_at: string | null
        }
        Insert: {
          after_photo_client_hash?: string | null
          after_photo_hash?: string | null
          after_photo_url?: string | null
          allocation_id?: string | null
          before_photo_client_hash?: string | null
          before_photo_hash?: string | null
          before_photo_url?: string | null
          captured_at?: string | null
          created_at?: string
          entry_number?: number | null
          field_worker_id: string
          field_worker_project_id?: string | null
          gps_accuracy_m?: number | null
          height_ft?: number | null
          id?: string
          latitude?: number | null
          length_ft?: number | null
          location_imprecise?: boolean | null
          location_name?: string | null
          longitude?: number | null
          photo_hash_mismatch?: boolean
          server_received_at?: string | null
          shop_name?: string | null
          shop_phone?: string | null
          sq_feet?: number | null
          status?: string
          submitted_at?: string | null
        }
        Update: {
          after_photo_client_hash?: string | null
          after_photo_hash?: string | null
          after_photo_url?: string | null
          allocation_id?: string | null
          before_photo_client_hash?: string | null
          before_photo_hash?: string | null
          before_photo_url?: string | null
          captured_at?: string | null
          created_at?: string
          entry_number?: number | null
          field_worker_id?: string
          field_worker_project_id?: string | null
          gps_accuracy_m?: number | null
          height_ft?: number | null
          id?: string
          latitude?: number | null
          length_ft?: number | null
          location_imprecise?: boolean | null
          location_name?: string | null
          longitude?: number | null
          photo_hash_mismatch?: boolean
          server_received_at?: string | null
          shop_name?: string | null
          shop_phone?: string | null
          sq_feet?: number | null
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
            foreignKeyName: "submissions_field_worker_project_id_fkey"
            columns: ["field_worker_project_id"]
            isOneToOne: false
            referencedRelation: "field_worker_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      weekly_reports: {
        Row: {
          allocation_id: string | null
          approved: number | null
          created_at: string
          id: string
          manager_signed_url: string | null
          rejected: number | null
          status: string | null
          supervisor_signed_url: string | null
          total_sq_feet: number | null
          total_submissions: number | null
          week_end: string | null
          week_start: string
        }
        Insert: {
          allocation_id?: string | null
          approved?: number | null
          created_at?: string
          id?: string
          manager_signed_url?: string | null
          rejected?: number | null
          status?: string | null
          supervisor_signed_url?: string | null
          total_sq_feet?: number | null
          total_submissions?: number | null
          week_end?: string | null
          week_start: string
        }
        Update: {
          allocation_id?: string | null
          approved?: number | null
          created_at?: string
          id?: string
          manager_signed_url?: string | null
          rejected?: number | null
          status?: string | null
          supervisor_signed_url?: string | null
          total_sq_feet?: number | null
          total_submissions?: number | null
          week_end?: string | null
          week_start?: string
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
      activate_project: { Args: { _project_id: string }; Returns: undefined }
      find_account_by_phone: {
        Args: { _phone: string }
        Returns: {
          masked_email: string
        }[]
      }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["field_worker", "admin", "supervisor", "manager", "auditor"],
    },
  },
} as const

