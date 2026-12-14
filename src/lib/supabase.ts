import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('your-supabase')
);

export const envValidationErrors: string[] = [];
if (!supabaseUrl || supabaseUrl.includes('your-project-ref')) {
  envValidationErrors.push('VITE_SUPABASE_URL is missing or placeholder.');
}
if (!supabaseAnonKey || supabaseAnonKey.includes('your-supabase')) {
  envValidationErrors.push('VITE_SUPABASE_ANON_KEY is missing or placeholder.');
}

if (envValidationErrors.length > 0) {
  console.error('Supabase environment validation failed:', envValidationErrors.join(' '));
}

export const supabase = createClient<Database>(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
