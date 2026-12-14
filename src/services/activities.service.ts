import { supabase } from '@/lib/supabase';
import type { ActivityType, LeadStatus } from '@/types/database.types';
import type { Activity, AuditLog, Lead, LeadStatusHistory, LeadWithOwner } from '@/types/crm.types';

export interface ActivityWithAuthor extends Activity {
  author?: { full_name: string } | null;
}

export interface StatusHistoryWithAuthor extends LeadStatusHistory {
  author?: { full_name: string } | null;
}

export const activitiesService = {
  async getLeadTimeline(leadId: string): Promise<{
    activities: ActivityWithAuthor[];
    statusHistory: StatusHistoryWithAuthor[];
    auditLogs: AuditLog[];
  }> {
    const [actRes, statusRes, auditRes] = await Promise.all([
      supabase
        .from('activities')
        .select('*, author:profiles!activities_performed_by_fkey(full_name)')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false }),
      supabase
        .from('lead_status_history')
        .select('*, author:profiles!lead_status_history_changed_by_fkey(full_name)')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false }),
      supabase
        .from('audit_logs')
        .select('*')
        .eq('entity_type', 'lead')
        .eq('entity_id', leadId)
        .order('created_at', { ascending: false }),
    ]);

    if (actRes.error) throw actRes.error;
    if (statusRes.error) throw statusRes.error;
    if (auditRes.error) throw auditRes.error;

    return {
      activities: (actRes.data as unknown as ActivityWithAuthor[]) || [],
      statusHistory: (statusRes.data as unknown as StatusHistoryWithAuthor[]) || [],
      auditLogs: auditRes.data || [],
    };
  },

  async addActivity(params: {
    leadId: string;
    activityType: ActivityType;
    notes: string;
    outcome?: string;
    performedBy: string;
  }): Promise<Activity> {
    const { data, error } = await supabase
      .from('activities')
      .insert({
        lead_id: params.leadId,
        activity_type: params.activityType,
        notes: params.notes.trim(),
        outcome: params.outcome?.trim() || null,
        completed_at: new Date().toISOString(),
        performed_by: params.performedBy,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async completeFollowupAndSchedule(params: {
    leadId: string;
    activityType: ActivityType;
    notes: string;
    outcome?: string | null;
    nextFollowUpAt: string | null;
    newStatus?: LeadStatus | null;
  }): Promise<Lead> {
    const { data, error } = await supabase.rpc('complete_followup_and_schedule', {
      p_lead_id: params.leadId,
      p_activity_type: params.activityType,
      p_notes: params.notes.trim(),
      p_outcome: params.outcome ?? null,
      p_next_follow_up_at: params.nextFollowUpAt,
      p_new_status: params.newStatus ?? null,
    });
    if (error) throw error;
    return data;
  },

  async listActiveFollowups(): Promise<LeadWithOwner[]> {
    const { data, error } = await supabase
      .from('leads')
      .select('*, owner:profiles!leads_assigned_to_fkey(id, full_name, contact_email, phone_e164)')
      .is('archived_at', null)
      .in('status', ['New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation'])
      .not('next_follow_up_at', 'is', null)
      .order('next_follow_up_at', { ascending: true });

    if (error) throw error;
    return (data as unknown as LeadWithOwner[]) || [];
  },
};
