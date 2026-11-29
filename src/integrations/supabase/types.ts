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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      accounting_sec_budget: {
        Row: {
          id: number
          next_at: string
        }
        Insert: {
          id?: number
          next_at?: string
        }
        Update: {
          id?: number
          next_at?: string
        }
        Relationships: []
      }
      director_votes: {
        Row: {
          abstain: number
          against: number
          broker_non_votes: number
          evidence_quote: string
          filing_url: string
          for: number
          page: number
          person_id: string
          support_pct: number | null
          ticker: string
          verified: boolean
          year: number
        }
        Insert: {
          abstain: number
          against: number
          broker_non_votes: number
          evidence_quote?: string
          filing_url: string
          for: number
          page?: number
          person_id: string
          support_pct?: number | null
          ticker: string
          verified?: boolean
          year: number
        }
        Update: {
          abstain?: number
          against?: number
          broker_non_votes?: number
          evidence_quote?: string
          filing_url?: string
          for?: number
          page?: number
          person_id?: string
          support_pct?: number | null
          ticker?: string
          verified?: boolean
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "director_votes_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "network_people"
            referencedColumns: ["id"]
          },
        ]
      }
      document_reports: {
        Row: {
          created_at: string
          id: string
          report: Json
        }
        Insert: {
          created_at?: string
          id?: string
          report: Json
        }
        Update: {
          created_at?: string
          id?: string
          report?: Json
        }
        Relationships: []
      }
      network_builds: {
        Row: {
          message: string | null
          metadata: Json
          status: string
          ticker: string
          updated_at: string
        }
        Insert: {
          message?: string | null
          metadata?: Json
          status?: string
          ticker: string
          updated_at?: string
        }
        Update: {
          message?: string | null
          metadata?: Json
          status?: string
          ticker?: string
          updated_at?: string
        }
        Relationships: []
      }
      network_edges: {
        Row: {
          company_ticker: string
          current: boolean
          edge_type: string
          evidence_quote: string
          filing_url: string
          id: string
          label: string
          page: number
          source_id: string
          source_type: string
          target_id: string
          target_type: string
          verified: boolean
        }
        Insert: {
          company_ticker: string
          current: boolean
          edge_type: string
          evidence_quote: string
          filing_url: string
          id: string
          label: string
          page: number
          source_id: string
          source_type: string
          target_id: string
          target_type: string
          verified?: boolean
        }
        Update: {
          company_ticker?: string
          current?: boolean
          edge_type?: string
          evidence_quote?: string
          filing_url?: string
          id?: string
          label?: string
          page?: number
          source_id?: string
          source_type?: string
          target_id?: string
          target_type?: string
          verified?: boolean
        }
        Relationships: []
      }
      network_orgs: {
        Row: {
          id: string
          name: string
          normalised_name: string
          ticker: string | null
        }
        Insert: {
          id: string
          name: string
          normalised_name: string
          ticker?: string | null
        }
        Update: {
          id?: string
          name?: string
          normalised_name?: string
          ticker?: string | null
        }
        Relationships: []
      }
      network_people: {
        Row: {
          id: string
          name: string
          normalised_name: string
        }
        Insert: {
          id: string
          name: string
          normalised_name: string
        }
        Update: {
          id?: string
          name?: string
          normalised_name?: string
        }
        Relationships: []
      }
      private_reports: {
        Row: {
          company_number: string
          created_at: string
          report: Json
          updated_at: string
        }
        Insert: {
          company_number: string
          created_at?: string
          report: Json
          updated_at?: string
        }
        Update: {
          company_number?: string
          created_at?: string
          report?: Json
          updated_at?: string
        }
        Relationships: []
      }
      register_request_budget: {
        Row: {
          id: number
          requested_at: string[]
        }
        Insert: {
          id?: number
          requested_at?: string[]
        }
        Update: {
          id?: number
          requested_at?: string[]
        }
        Relationships: []
      }
      report_investigations: {
        Row: {
          created_at: string
          depth: number
          error: string | null
          id: string
          parent_id: string | null
          report_url: string
          result: Json | null
          seed: Json
          status: string
          ticker: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          depth: number
          error?: string | null
          id: string
          parent_id?: string | null
          report_url: string
          result?: Json | null
          seed: Json
          status?: string
          ticker: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          depth?: number
          error?: string | null
          id?: string
          parent_id?: string | null
          report_url?: string
          result?: Json | null
          seed?: Json
          status?: string
          ticker?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_investigations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "report_investigations"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          filing_url: string | null
          message: string | null
          report: Json | null
          status: string
          ticker: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          filing_url?: string | null
          message?: string | null
          report?: Json | null
          status?: string
          ticker: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          filing_url?: string | null
          message?: string | null
          report?: Json | null
          status?: string
          ticker?: string
          updated_at?: string
        }
        Relationships: []
      }
      sec_response_cache: {
        Row: {
          expires_at: string
          fetched_at: string
          payload: Json
          url: string
        }
        Insert: {
          expires_at?: string
          fetched_at?: string
          payload: Json
          url: string
        }
        Update: {
          expires_at?: string
          fetched_at?: string
          payload?: Json
          url?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_register_request: { Args: never; Returns: boolean }
      claim_report_investigation: {
        Args: {
          p_id: string
          p_parent_id: string
          p_report_url: string
          p_seed: Json
          p_ticker: string
          p_title: string
        }
        Returns: Json
      }
      reserve_accounting_sec_request: { Args: never; Returns: string }
      save_network_snapshot: { Args: { payload: Json }; Returns: undefined }
    }
    Enums: {
      [_ in never]: never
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
  public: {
    Enums: {},
  },
} as const
