import { supabase } from '@/lib/supabase';
import type { DashboardMetrics, LeadWithOwner, SalespersonReportRow } from '@/types/crm.types';

export const reportsService = {
  async getDashboardMetrics(startAt: string, endAt: string): Promise<DashboardMetrics> {
    const { data, error } = await supabase.rpc('get_dashboard_metrics', {
      p_start_at: startAt,
      p_end_at: endAt,
    });
    if (error) throw error;
    return data as unknown as DashboardMetrics;
  },

  async getSalespersonReport(startAt: string, endAt: string): Promise<SalespersonReportRow[]> {
    const { data, error } = await supabase.rpc('get_salesperson_report', {
      p_start_at: startAt,
      p_end_at: endAt,
    });
    if (error) throw error;
    return data || [];
  },

  async getExportableLeads(startAt: string, endAt: string): Promise<LeadWithOwner[]> {
    const { data, error } = await supabase
      .from('leads')
      .select('*, owner:profiles!leads_assigned_to_fkey(id, full_name, contact_email, phone_e164)')
      .is('archived_at', null)
      .gte('created_at', startAt)
      .lte('created_at', endAt)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data as unknown as LeadWithOwner[]) || [];
  },
};
