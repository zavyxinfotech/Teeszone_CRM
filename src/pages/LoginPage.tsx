import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
  Mail,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/auth.service';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  forgotPasswordSchema,
  passwordLoginSchema,
  passwordSignupSchema,
  type ForgotPasswordInput,
  type PasswordLoginInput,
  type PasswordSignupInput,
} from '@/schemas/auth.schema';
import { TeesZoneLogo } from '@/components/layout/TeesZoneLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type AuthMode = 'login' | 'signup' | 'forgot';

export function LoginPage() {
  const { user, profile, disabledError, clearDisabledError } = useAuth();
  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm<PasswordLoginInput>({
    resolver: zodResolver(passwordLoginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const signupForm = useForm<PasswordSignupInput>({
    resolver: zodResolver(passwordSignupSchema),
    defaultValues: { full_name: '', identifier: '', password: '', confirmPassword: '' },
  });

  const forgotForm = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  if (user && profile?.is_active) {
    return <Navigate to="/dashboard" replace />;
  }

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setAuthError(null);
    setInfoMsg(null);
    clearDisabledError();
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    const lower = raw.toLowerCase();
    if (lower.includes('failed to fetch') || lower.includes('network')) {
      return 'Network error: unable to reach Supabase authentication server. Check your internet connection.';
    }
    if (lower.includes('email not confirmed')) {
      return 'Your email address is not confirmed yet. Please check your inbox or contact the administrator.';
    }
    if (lower.includes('banned') || lower.includes('disabled')) {
      return 'Your account has been disabled. Contact the administrator.';
    }
    if (lower.includes('invalid login credentials')) {
      return 'Invalid login identity or password. Note: Sales executives must use their assigned login email, not the shared office contact email.';
    }
    return raw || 'Authentication failed. Please try again.';
  };

  const handleLoginSubmit = async (values: PasswordLoginInput) => {
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    clearDisabledError();
    try {
      await authService.signInWithPassword(values.identifier, values.password);
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (values: PasswordSignupInput) => {
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      const data = await authService.signUpWithPassword(
        values.full_name,
        values.identifier,
        values.password
      );
      if (data.session) {
        setInfoMsg('Account created. Redirecting to your workspace...');
      } else {
        setInfoMsg(
          'Account created! If email confirmation is enabled in Supabase, please confirm your email before signing in.'
        );
        signupForm.reset();
        setMode('login');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (values: ForgotPasswordInput) => {
    setSubmitting(true);
    setAuthError(null);
    setInfoMsg(null);
    try {
      await authService.sendPasswordReset(values.email);
      setInfoMsg('Password reset instructions have been sent to your email.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to send reset email');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F8F9FB] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6 tz-animate-enter">
        <div className="flex flex-col items-center text-center space-y-2">
          <TeesZoneLogo className="justify-center" variant="stacked" size="lg" />
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            TeesZone Clothing Private Limited
          </p>
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-xl text-slate-900">
              {mode === 'login'
                ? 'Sign in to Sales Workspace'
                : mode === 'signup'
                  ? 'Create Sales Account'
                  : 'Reset Password'}
            </CardTitle>
            <CardDescription>
              {mode === 'forgot'
                ? 'Enter your login email to receive a password reset link.'
                : 'Use your email address or mobile number with your password.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!isSupabaseConfigured && (
              <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  Supabase is not configured. Add <code>VITE_SUPABASE_URL</code> and{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code> to <code>.env.local</code>.
                </div>
              </div>
            )}

            {(authError || disabledError) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{disabledError || authError}</span>
              </div>
            )}

            {infoMsg && (
              <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{infoMsg}</span>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`rounded-md py-2 text-xs font-medium transition-colors ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={loginForm.handleSubmit(handleLoginSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-identifier">Email or Mobile Number</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      placeholder="example@gmail.com or +91 9876543210"
                      className="pl-9"
                      {...loginForm.register('identifier')}
                    />
                  </div>
                  {loginForm.formState.errors.identifier && (
                    <p className="text-xs text-rose-600">
                      {loginForm.formState.errors.identifier.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">Password</Label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="pl-9 pr-10"
                      {...loginForm.register('password')}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {loginForm.formState.errors.password && (
                    <p className="text-xs text-rose-600">
                      {loginForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign In
                </Button>
              </form>
            )}

            {mode === 'signup' && (
              <form onSubmit={signupForm.handleSubmit(handleSignupSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="Your full name"
                      className="pl-9"
                      {...signupForm.register('full_name')}
                    />
                  </div>
                  {signupForm.formState.errors.full_name && (
                    <p className="text-xs text-rose-600">
                      {signupForm.formState.errors.full_name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-identifier">Email or Mobile Number</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="signup-identifier"
                      type="text"
                      placeholder="example@gmail.com or +91 9876543210"
                      className="pl-9"
                      {...signupForm.register('identifier')}
                    />
                  </div>
                  {signupForm.formState.errors.identifier && (
                    <p className="text-xs text-rose-600">
                      {signupForm.formState.errors.identifier.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      className="pl-9 pr-10"
                      {...signupForm.register('password')}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-2.5 p-1 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {signupForm.formState.errors.password && (
                    <p className="text-xs text-rose-600">
                      {signupForm.formState.errors.password.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm">Confirm Password</Label>
                  <Input
                    id="signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter password"
                    {...signupForm.register('confirmPassword')}
                  />
                  {signupForm.formState.errors.confirmPassword && (
                    <p className="text-xs text-rose-600">
                      {signupForm.formState.errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Account
                </Button>
              </form>
            )}

            {mode === 'forgot' && (
              <form onSubmit={forgotForm.handleSubmit(handleForgotSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email">Login Email</Label>
                  <Input
                    id="forgot-email"
                    type="email"
                    placeholder="example@gmail.com"
                    {...forgotForm.register('email')}
                  />
                  {forgotForm.formState.errors.email && (
                    <p className="text-xs text-rose-600">
                      {forgotForm.formState.errors.email.message}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    onClick={() => switchMode('login')}
                  >
                    Back to Sign In
                  </Button>
                  <Button type="submit" className="flex-1" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Reset Link
                  </Button>
                </div>
              </form>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Secured by Supabase Auth & Row Level Security</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
