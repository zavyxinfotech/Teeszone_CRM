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
        setDisabledError('Your user profile is not provisioned. Contact the Managing Director.');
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
      console.error('Failed to load user profile:', err);
      setProfile(null);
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
    if (user) {
      await loadProfile(user.id);
    }
  }, [user, loadProfile]);

  const signOut = useCallback(async () => {
    await authService.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  }, []);

  const clearDisabledError = useCallback(() => setDisabledError(null), []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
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
