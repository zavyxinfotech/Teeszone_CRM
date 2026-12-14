import { Link } from 'react-router-dom';
import { KeyRound, Mail, Phone, Shield, User } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BackButton } from '@/components/layout/BackButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export function ProfilePage() {
  const { profile, user } = useAuth();

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <BackButton fallbackTo="/dashboard" label="Back" />
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">My Profile & Security</h1>
        <p className="text-sm text-slate-500">
          View your TeesZone CRM account details and manage your password.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle>{profile?.full_name || 'Sales User'}</CardTitle>
              <CardDescription>{profile?.designation || 'TeesZone Sales Team'}</CardDescription>
            </div>
            <Badge>{profile?.role === 'admin' ? 'Admin' : 'Sales Executive'}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          <div className="flex items-center gap-2.5">
            <User className="h-4 w-4 text-slate-400 shrink-0" />
            <span>
              Login Identity: <strong className="font-mono text-xs">{profile?.auth_email || user?.email}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Business Contact Email: {profile?.contact_email || '—'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="font-mono">{profile?.phone_e164 || '—'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Status: {profile?.is_active ? 'Active' : 'Inactive'}</span>
          </div>

          <div className="pt-4 border-t">
            <Button asChild variant="outline">
              <Link to="/change-password">
                <KeyRound className="h-4 w-4" />
                Change Password
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
