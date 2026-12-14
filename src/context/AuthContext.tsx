import React, { createContext, useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { authService } from '@/services/auth.service';
import type { Profile } from '@/types/crm.types';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  mustChangePassword: boolean;
  disabledError: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  clearDisabledError: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [disabledError, setDisabledError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string) => {
    try {
      const prof = await authService.fetchMyProfile(userId);
      if (!prof) {
        setProfile(null);
        setDisabledError(
          'Your CRM profile is not provisioned or your account is inactive. Contact the administrator.'
        );
        await supabase.auth.signOut();
        return;
      }
      if (!prof.is_active) {
        setProfile(null);
        setDisabledError('Your account has been deactivated. Contact the administrator.');
        await supabase.auth.signOut();
        return;
      }
      setDisabledError(null);
      setProfile(prof);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load user profile';
      console.error('Failed to load user profile:', msg);
      setProfile(null);
      setDisabledError(
        msg.toLowerCase().includes('permission denied')
          ? 'Database permissions for CRM profiles are not yet configured. Contact the administrator.'
          : `Unable to load your CRM profile: ${msg}`
      );
      await supabase.auth.signOut();
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      if (initialSession?.user) {
        await loadProfile(initialSession.user.id);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (nextSession?.user) {
        await loadProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    const {
      data: { user: latestUser },
    } = await supabase.auth.getUser();
    if (latestUser) {
      setUser(latestUser);
      await loadProfile(latestUser.id);
    }
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const clearDisabledError = useCallback(() => setDisabledError(null), []);

  const mustChangePassword = Boolean(
    profile?.must_change_password || user?.user_metadata?.must_change_password === true
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        mustChangePassword,
        disabledError,
        refreshProfile,
        signOut,
        clearDisabledError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
