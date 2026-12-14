import type { Database, LeadSource, LeadStatus } from './database.types';

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Lead = Database['public']['Tables']['leads']['Row'];
export type Activity = Database['public']['Tables']['activities']['Row'];
export type LeadStatusHistory = Database['public']['Tables']['lead_status_history']['Row'];
export type NotificationItem = Database['public']['Tables']['notifications']['Row'];
export type AuditLog = Database['public']['Tables']['audit_logs']['Row'];
export type CrmSettings = Database['public']['Tables']['crm_settings']['Row'];

export interface LeadWithOwner extends Lead {
  owner?: Pick<Profile, 'id' | 'full_name' | 'contact_email' | 'phone_e164'> | null;
}

export const LEAD_SOURCES: LeadSource[] = [
  'Website',
  'Facebook / Instagram Ads',
  'WhatsApp',
  'BNI Referral',
  'Customer Referral',
  'Cold Calling',
  'Exhibition / Events',
  'LinkedIn',
  'Existing Customer',
  'Other',
];

export const PRODUCT_CATEGORIES: string[] = [
  'Corporate Polo T-Shirts',
  'Corporate Uniforms',
  'School Uniforms',
  'Event T-Shirts',
  'Sportswear',
  'Blank Apparel',
  'Other',
];

export const ACTIVE_STATUSES: LeadStatus[] = [
  'New',
  'Contacted',
  'Qualified',
  'Quotation Sent',
  'Negotiation',
];

export const CLOSED_STATUSES: LeadStatus[] = ['Won', 'Lost', 'Not Interested'];

export const ALL_STATUSES: LeadStatus[] = [...ACTIVE_STATUSES, ...CLOSED_STATUSES];

export const LOST_REASONS: string[] = [
  'Price too high',
  'Competitor chosen',
  'Requirement cancelled',
  'Delayed timeline',
  'Quality / specification mismatch',
  'No response after follow-up',
  'Other',
];

export const NOT_INTERESTED_REASONS: string[] = [
  'No current requirement',
  'Low budget',
  'Already has fixed vendor',
  'Out of service area',
  'Invalid / wrong inquiry',
  'Other',
];

export interface DashboardMetrics {
  total_leads: number;
  new_leads_today: number;
  active_prospects: number;
  followups_due_today: number;
  overdue_followups: number;
  upcoming_followups: number;
  followups_completed: number;
  quotations_sent: number;
  orders_won: number;
  orders_lost: number;
  conversion_rate: number;
  total_sales_value: number;
  pipeline: { status: LeadStatus; count: number }[];
  sources: { source: string; count: number }[];
  monthly: { month: string; leads: number; sales_value: number }[];
}

export interface SalespersonReportRow {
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
}

export interface DuplicateCheckResult {
  is_duplicate: boolean;
  can_view_details?: boolean;
  can_override?: boolean;
  message?: string;
  lead?: {
    id: string;
    company_name: string;
    contact_person: string;
    status: LeadStatus;
    owner_name: string;
    created_at: string;
  };
}
