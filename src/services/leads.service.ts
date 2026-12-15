import { supabase } from '@/lib/supabase';
import type { Database, LeadSource, LeadStatus } from '@/types/database.types';
import type { DuplicateCheckResult, Lead, LeadWithOwner } from '@/types/crm.types';

export interface LeadQueryParams {
  search?: string;
  status?: LeadStatus | 'ALL' | 'ACTIVE';
  assignedTo?: string | 'ALL';
  source?: LeadSource | 'ALL';
  productInterest?: string | 'ALL';
  city?: string;
  createdFrom?: string;
  createdTo?: string;
  followUpFrom?: string;
  followUpTo?: string;
  minQty?: number;
  maxQty?: number;
  includeArchived?: boolean;
  sortBy?: 'created_at' | 'next_follow_up_at' | 'expected_quantity' | 'company_name';
  sortAsc?: boolean;
  page?: number;
  pageSize?: number;
}

export const leadsService = {
  async listLeads(params: LeadQueryParams = {}): Promise<{ data: LeadWithOwner[]; count: number }> {
    const {
      search,
      status = 'ALL',
      assignedTo = 'ALL',
      source = 'ALL',
      productInterest = 'ALL',
      city,
      createdFrom,
      createdTo,
      followUpFrom,
      followUpTo,
      minQty,
      maxQty,
      includeArchived = false,
      sortBy = 'created_at',
      sortAsc = false,
      page = 1,
      pageSize = 20,
    } = params;

    let query = supabase
      .from('leads')
      .select(
        '*, owner:profiles!leads_assigned_to_fkey(id, full_name, contact_email, phone_e164)',
        { count: 'exact' }
      );

    if (!includeArchived) {
      query = query.is('archived_at', null);
    }

    if (search && search.trim()) {
      const term = `%${search.trim()}%`;
      query = query.or(`company_name.ilike.${term},contact_person.ilike.${term},mobile_e164.ilike.${term}`);
    }

    if (status === 'ACTIVE') {
      query = query.in('status', ['New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation']);
    } else if (status !== 'ALL') {
      query = query.eq('status', status);
    }

    if (assignedTo && assignedTo !== 'ALL') {
      query = query.eq('assigned_to', assignedTo);
    }

    if (source && source !== 'ALL') {
      query = query.eq('source', source);
    }

    if (productInterest && productInterest !== 'ALL') {
      query = query.contains('product_interest', [productInterest]);
    }

    if (city && city.trim()) {
      query = query.ilike('city', `%${city.trim()}%`);
    }

    if (createdFrom) query = query.gte('created_at', createdFrom);
    if (createdTo) query = query.lte('created_at', createdTo);
    if (followUpFrom) query = query.gte('next_follow_up_at', followUpFrom);
    if (followUpTo) query = query.lte('next_follow_up_at', followUpTo);
    if (typeof minQty === 'number' && !Number.isNaN(minQty)) query = query.gte('expected_quantity', minQty);
    if (typeof maxQty === 'number' && !Number.isNaN(maxQty)) query = query.lte('expected_quantity', maxQty);

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    query = query.order(sortBy, { ascending: sortAsc, nullsFirst: false }).range(from, to);

    const { data, error, count } = await query;
    if (error) throw error;

    return {
      data: (data as unknown as LeadWithOwner[]) || [],
      count: count ?? 0,
    };
  },

  async listLeadsForExport(
    params: Omit<LeadQueryParams, 'page' | 'pageSize'> = {}
  ): Promise<LeadWithOwner[]> {
    const batchSize = 500;
    const all: LeadWithOwner[] = [];
    let page = 1;

    while (true) {
      const { data, count } = await this.listLeads({
        ...params,
        page,
        pageSize: batchSize,
      });
      all.push(...data);
      if (data.length < batchSize || all.length >= count) {
        break;
      }
      page += 1;
    }

    const deduped = new Map<string, LeadWithOwner>();
    for (const lead of all) {
      if (!deduped.has(lead.id)) deduped.set(lead.id, lead);
    }
    return Array.from(deduped.values());
  },

  async getLeadById(id: string): Promise<LeadWithOwner> {
    const { data, error } = await supabase
      .from('leads')
      .select('*, owner:profiles!leads_assigned_to_fkey(id, full_name, contact_email, phone_e164)')
      .eq('id', id)
      .single();

    if (error) throw error;
    return data as unknown as LeadWithOwner;
  },

  async checkDuplicateMobile(mobileE164: string): Promise<DuplicateCheckResult> {
    const { data, error } = await supabase.rpc('check_duplicate_active_lead', {
      p_mobile_e164: mobileE164,
    });
    if (error) throw error;
    return data as unknown as DuplicateCheckResult;
  },

  async createLead(payload: Database['public']['Tables']['leads']['Insert']): Promise<Lead> {
    const { data, error } = await supabase.from('leads').insert(payload).select().single();
    if (error) throw error;
    return data;
  },

  async updateLead(id: string, payload: Database['public']['Tables']['leads']['Update']): Promise<Lead> {
    const { data, error } = await supabase.from('leads').update(payload).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async archiveLead(id: string): Promise<Lead> {
    const { data, error } = await supabase
      .from('leads')
      .update({ archived_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async restoreLead(id: string): Promise<Lead> {
    const { data, error } = await supabase
      .from('leads')
      .update({ archived_at: null })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async transitionStatus(params: {
    leadId: string;
    newStatus: LeadStatus;
    remarks?: string | null;
    nextFollowUpAt?: string | null;
    finalOrderValue?: number | null;
    conversionDate?: string | null;
    lostReason?: string | null;
    notInterestedReason?: string | null;
    quotationReference?: string | null;
  }): Promise<Lead> {
    const { data, error } = await supabase.rpc('transition_lead_status', {
      p_lead_id: params.leadId,
      p_new_status: params.newStatus,
      p_remarks: params.remarks ?? null,
      p_next_follow_up_at: params.nextFollowUpAt ?? null,
      p_final_order_value: params.finalOrderValue ?? null,
      p_conversion_date: params.conversionDate ?? null,
      p_lost_reason: params.lostReason ?? null,
      p_not_interested_reason: params.notInterestedReason ?? null,
      p_quotation_reference: params.quotationReference ?? null,
    });
    if (error) throw error;
    return data;
  },

  async reassignLead(leadId: string, newOwnerId: string, reason?: string): Promise<Lead> {
    const { data, error } = await supabase.rpc('reassign_lead', {
      p_lead_id: leadId,
      p_new_owner_id: newOwnerId,
      p_reason: reason ?? null,
    });
    if (error) throw error;
    return data;
  },
};
