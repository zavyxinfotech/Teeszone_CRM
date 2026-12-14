export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'admin' | 'sales_executive';

export type LeadSource =
  | 'Website'
  | 'Facebook / Instagram Ads'
  | 'WhatsApp'
  | 'BNI Referral'
  | 'Customer Referral'
  | 'Cold Calling'
  | 'Exhibition / Events'
  | 'LinkedIn'
  | 'Existing Customer'
  | 'Other';

export type LeadStatus =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Quotation Sent'
  | 'Negotiation'
  | 'Won'
  | 'Lost'
  | 'Not Interested';

export type ActivityType =
  | 'Call'
  | 'WhatsApp'
  | 'Email'
  | 'Meeting'
  | 'Quotation'
  | 'Follow-up'
  | 'Note'
  | 'System';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          designation: string | null;
          contact_email: string;
          auth_email: string;
          phone_e164: string | null;
          role: UserRole;
          is_active: boolean;
          must_change_password?: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          designation?: string | null;
          contact_email: string;
          auth_email: string;
          phone_e164?: string | null;
          role?: UserRole;
          is_active?: boolean;
          must_change_password?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          designation?: string | null;
          contact_email?: string;
          auth_email?: string;
          phone_e164?: string | null;
          role?: UserRole;
          is_active?: boolean;
          must_change_password?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      crm_settings: {
        Row: {
          id: string;
          company_name: string;
          lead_sources: string[];
          product_categories: string[];
          lost_reasons: string[];
          not_interested_reasons: string[];
          duplicate_override_enabled: boolean;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_name?: string;
          lead_sources?: string[];
          product_categories?: string[];
          lost_reasons?: string[];
          not_interested_reasons?: string[];
          duplicate_override_enabled?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          company_name?: string;
          lead_sources?: string[];
          product_categories?: string[];
          lost_reasons?: string[];
          not_interested_reasons?: string[];
          duplicate_override_enabled?: boolean;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          id: string;
          contact_person: string;
          company_name: string;
          mobile_e164: string;
          whatsapp_e164: string | null;
          email: string | null;
          city: string;
          source: LeadSource;
          product_interest: string[];
          custom_product_interest: string | null;
          expected_quantity: number;
          assigned_to: string;
          created_by: string;
          status: LeadStatus;
          next_follow_up_at: string | null;
          expected_order_value: number | null;
          final_order_value: number | null;
          quotation_reference: string | null;
          remarks: string | null;
          won_at: string | null;
          lost_at: string | null;
          lost_reason: string | null;
          not_interested_reason: string | null;
          duplicate_override_reason: string | null;
          duplicate_overridden_by: string | null;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          contact_person: string;
          company_name: string;
          mobile_e164: string;
          whatsapp_e164?: string | null;
          email?: string | null;
          city: string;
          source: LeadSource;
          product_interest: string[];
          custom_product_interest?: string | null;
          expected_quantity: number;
          assigned_to: string;
          created_by: string;
          status?: LeadStatus;
          next_follow_up_at?: string | null;
          expected_order_value?: number | null;
          final_order_value?: number | null;
          quotation_reference?: string | null;
          remarks?: string | null;
          won_at?: string | null;
          lost_at?: string | null;
          lost_reason?: string | null;
          not_interested_reason?: string | null;
          duplicate_override_reason?: string | null;
          duplicate_overridden_by?: string | null;
          archived_at?: string | null;
        };
        Update: {
          contact_person?: string;
          company_name?: string;
          mobile_e164?: string;
          whatsapp_e164?: string | null;
          email?: string | null;
          city?: string;
          source?: LeadSource;
          product_interest?: string[];
          custom_product_interest?: string | null;
          expected_quantity?: number;
          assigned_to?: string;
          status?: LeadStatus;
          next_follow_up_at?: string | null;
          expected_order_value?: number | null;
          final_order_value?: number | null;
          quotation_reference?: string | null;
          remarks?: string | null;
          won_at?: string | null;
          lost_at?: string | null;
          lost_reason?: string | null;
          not_interested_reason?: string | null;
          archived_at?: string | null;
        };
        Relationships: [];
      };
      activities: {
        Row: {
          id: string;
          lead_id: string;
          activity_type: ActivityType;
          notes: string;
          outcome: string | null;
          scheduled_at: string | null;
          completed_at: string | null;
          performed_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          activity_type: ActivityType;
          notes: string;
          outcome?: string | null;
          scheduled_at?: string | null;
          completed_at?: string | null;
          performed_by: string;
        };
        Update: never;
        Relationships: [];
      };
      lead_status_history: {
        Row: {
          id: string;
          lead_id: string;
          old_status: LeadStatus | null;
          new_status: LeadStatus;
          changed_by: string;
          change_reason: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          notification_type: string;
          title: string;
          message: string;
          related_lead_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          recipient_id: string;
          notification_type: string;
          title: string;
          message: string;
          related_lead_id?: string | null;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          actor_id: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          old_values: Json | null;
          new_values: Json | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      check_duplicate_active_lead: {
        Args: { p_mobile_e164: string };
        Returns: Json;
      };
      clear_my_must_change_password: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      complete_followup_and_schedule: {
        Args: {
          p_lead_id: string;
          p_activity_type: ActivityType;
          p_notes: string;
          p_outcome: string | null;
          p_next_follow_up_at: string | null;
          p_new_status?: LeadStatus | null;
        };
        Returns: Database['public']['Tables']['leads']['Row'];
      };
      transition_lead_status: {
        Args: {
          p_lead_id: string;
          p_new_status: LeadStatus;
          p_remarks?: string | null;
          p_next_follow_up_at?: string | null;
          p_final_order_value?: number | null;
          p_conversion_date?: string | null;
          p_lost_reason?: string | null;
          p_not_interested_reason?: string | null;
          p_quotation_reference?: string | null;
        };
        Returns: Database['public']['Tables']['leads']['Row'];
      };
      reassign_lead: {
        Args: {
          p_lead_id: string;
          p_new_owner_id: string;
          p_reason?: string | null;
        };
        Returns: Database['public']['Tables']['leads']['Row'];
      };
      deactivate_user_and_reassign: {
        Args: {
          p_user_id: string;
          p_reassign_to_id: string;
        };
        Returns: Json;
      };
      get_dashboard_metrics: {
        Args: {
          p_start_at: string;
          p_end_at: string;
        };
        Returns: Json;
      };
      get_salesperson_report: {
        Args: {
          p_start_at: string;
          p_end_at: string;
        };
        Returns: {
          executive_id: string;
          executive_name: string;
          leads_assigned: number;
          leads_created: number;
          followups_completed: number;
          quotations_sent: number;
          won_leads: number;
          lost_leads: number;
          conversion_rate: number;
          sales_value: number;
        }[];
      };
    };
  };
}
