import { supabase } from '@/lib/supabase';
import { normalizePhoneToE164 } from '@/lib/validation';
import type { Profile } from '@/types/crm.types';

export const authService = {
  async signInWithPassword(identifier: string, password: string) {
    const trimmed = identifier.trim();
    if (trimmed.includes('@')) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmed.toLowerCase(),
        password,
      });
      if (error) throw error;
      return data;
    }

    const phoneRes = normalizePhoneToE164(trimmed);
    if (!phoneRes.valid || !phoneRes.e164) {
      throw new Error(phoneRes.error || 'Invalid mobile number');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      phone: phoneRes.e164,
      password,
    });
    if (error) throw error;
    return data;
  },

  async signUpWithPassword(fullName: string, identifier: string, password: string) {
    const trimmed = identifier.trim();
    const metadata = { full_name: fullName.trim() };

    if (trimmed.includes('@')) {
      const { data, error } = await supabase.auth.signUp({
        email: trimmed.toLowerCase(),
        password,
        options: { data: metadata },
      });
      if (error) throw error;
      return data;
    }

    const phoneRes = normalizePhoneToE164(trimmed);
    if (!phoneRes.valid || !phoneRes.e164) {
      throw new Error(phoneRes.error || 'Invalid mobile number');
    }

    const { data, error } = await supabase.auth.signUp({
      phone: phoneRes.e164,
      password,
      options: { data: metadata },
    });
    if (error) throw error;
    return data;
  },

  async sendPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  },

  async updatePassword(newPassword: string) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  async fetchMyProfile(userId: string): Promise<Profile | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    return data;
  },
};
