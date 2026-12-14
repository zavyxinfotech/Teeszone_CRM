import { supabase } from '@/lib/supabase';
import type { CrmSettings, Profile } from '@/types/crm.types';
import type { UserRole } from '@/types/database.types';

export const usersService = {
  async listProfiles(): Promise<Profile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('role', { ascending: true })
      .order('full_name', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async listActiveOwners(): Promise<Pick<Profile, 'id' | 'full_name' | 'role'>[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role')
      .eq('is_active', true)
      .order('full_name', { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createUserViaEdgeFunction(payload: {
    full_name: string;
    designation?: string;
    contact_email: string;
    auth_email: string;
    phone_e164?: string | null;
    role: UserRole;
    password: string;
  }): Promise<Profile> {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'create_user', ...payload },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data.user;
  },

  async updateUserViaEdgeFunction(payload: {
    user_id: string;
    full_name?: string;
    designation?: string;
    contact_email?: string;
    phone_e164?: string | null;
    role?: UserRole;
    is_active?: boolean;
  }): Promise<Profile> {
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { action: 'update_user', ...payload },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data.user;
  },

  async deactivateAndReassign(userId: string, reassignToId: string) {
    const { data, error } = await supabase.rpc('deactivate_user_and_reassign', {
      p_user_id: userId,
      p_reassign_to_id: reassignToId,
    });
    if (error) throw error;
    return data;
  },

  async getSettings(): Promise<CrmSettings | null> {
    const { data, error } = await supabase.from('crm_settings').select('*').limit(1).maybeSingle();
    if (error) throw error;
    return data as unknown as CrmSettings | null;
  },

  async updateSettings(
    id: string,
    updates: Partial<Pick<CrmSettings, 'company_name' | 'lead_sources' | 'product_categories' | 'lost_reasons' | 'duplicate_override_enabled'>>,
    actorId: string
  ) {
    const { data, error } = await supabase
      .from('crm_settings')
      .update({ ...updates, updated_by: actorId })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },
};
