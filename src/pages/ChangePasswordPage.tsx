import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/lib/supabase';
import { BackButton } from '@/components/layout/BackButton';
import { TeesZoneLogo } from '@/components/layout/TeesZoneLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'Password is too long')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: 'New password must be different from your temporary/current password',
    path: ['newPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordPage() {
  const { user, profile, mustChangePassword, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [showPasswords, setShowPasswords] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    if (!user) return;
    setError(null);
    try {
      const loginEmail = profile?.auth_email || user.email;
      if (loginEmail) {
        const { error: verifyErr } = await supabase.auth.signInWithPassword({
          email: loginEmail,
          password: values.currentPassword,
        });
        if (verifyErr) {
          setError('Current password is incorrect.');
          return;
        }
      }

      const { error: updateErr } = await supabase.auth.updateUser({
        password: values.newPassword,
        data: { must_change_password: false },
      });
      if (updateErr) throw updateErr;

      // Clear DB flag if migration 005 is applied
      await supabase.rpc('clear_my_must_change_password').then(({ error: rpcErr }) => {
        if (rpcErr && !rpcErr.message.includes('Could not find the function')) {
          console.warn('clear_my_must_change_password note:', rpcErr.message);
        }
      });

      await refreshProfile();
      setSuccess(true);
      setTimeout(() => navigate('/dashboard', { replace: true }), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <TeesZoneLogo variant="stacked" size="lg" />
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader>
            {!mustChangePassword && (
              <div className="mb-1">
                <BackButton fallbackTo="/profile" label="Back" />
              </div>
            )}
            <CardTitle>
              {mustChangePassword ? 'Password Change Required' : 'Change Password'}
            </CardTitle>
            <CardDescription>
              {mustChangePassword
                ? 'For your security, please replace your temporary password before accessing TeesZone CRM.'
                : 'Update your account password.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Password updated! Redirecting to your workspace...</span>
              </div>
            )}

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="cp-current">Current / Temporary Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="cp-current"
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pl-9 pr-10"
                    {...form.register('currentPassword')}
                  />
                  <button
                    type="button"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                    onClick={() => setShowPasswords((p) => !p)}
                    className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {form.formState.errors.currentPassword && (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.currentPassword.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp-new">New Password</Label>
                <Input
                  id="cp-new"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Min 8 chars, upper, lower & number"
                  {...form.register('newPassword')}
                />
                {form.formState.errors.newPassword && (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cp-confirm">Confirm New Password</Label>
                <Input
                  id="cp-confirm"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  {...form.register('confirmPassword')}
                />
                {form.formState.errors.confirmPassword && (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting || success}
              >
                {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Save New Password
              </Button>
            </form>

            <div className="pt-2 border-t flex justify-between items-center text-xs">
              <span className="text-slate-500 truncate">
                Signed in as {profile?.full_name || user?.email}
              </span>
              <button
                type="button"
                onClick={() => signOut()}
                className="inline-flex items-center gap-1 text-rose-700 hover:underline font-medium shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
