import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, UserX, UserCheck, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BackButton } from '@/components/layout/BackButton';
import { usersService } from '@/services/users.service';
import { createUserSchema, type CreateUserValues } from '@/schemas/user.schema';
import { normalizePhoneToE164 } from '@/lib/validation';
import type { Profile } from '@/types/crm.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function UsersPage() {
  const { profile: currentAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<Profile | null>(null);
  const [reassignToId, setReassignToId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['team-users'],
    queryFn: () => usersService.listProfiles(),
  });

  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      full_name: '',
      designation: 'Sales Executive',
      contact_email: '',
      auth_email: '',
      phone_raw: '',
      role: 'sales_executive',
      password: '',
    },
  });

  const activeOthers = users.filter(
    (u) => u.is_active && deactivateTarget && u.id !== deactivateTarget.id
  );

  const onCreateUser = async (values: CreateUserValues) => {
    setActionError(null);
    let phoneE164: string | null = null;
    if (values.phone_raw) {
      const res = normalizePhoneToE164(values.phone_raw);
      if (res.valid && res.e164) phoneE164 = res.e164;
    }

    try {
      await usersService.createUserViaEdgeFunction({
        full_name: values.full_name,
        designation: values.designation,
        contact_email: values.contact_email,
        auth_email: values.auth_email,
        phone_e164: phoneE164,
        role: values.role,
        password: values.password,
      });
      form.reset();
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['team-users'] });
      queryClient.invalidateQueries({ queryKey: ['active-owners'] });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Failed to create user. Ensure the admin-users Edge Function is deployed.'
      );
    }
  };

  const handleDeactivateConfirm = async () => {
    if (!deactivateTarget || !reassignToId) return;
    setBusy(true);
    setActionError(null);
    try {
      await usersService.deactivateAndReassign(deactivateTarget.id, reassignToId);
      setDeactivateTarget(null);
      queryClient.invalidateQueries({ queryKey: ['team-users'] });
      queryClient.invalidateQueries({ queryKey: ['active-owners'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to deactivate user');
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async (user: Profile) => {
    setBusy(true);
    setActionError(null);
    try {
      await usersService.updateUserViaEdgeFunction({
        user_id: user.id,
        is_active: true,
      });
      queryClient.invalidateQueries({ queryKey: ['team-users'] });
      queryClient.invalidateQueries({ queryKey: ['active-owners'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reactivate user');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <BackButton fallbackTo="/dashboard" label="Back" />
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">Team Management</h1>
          <p className="text-sm text-slate-500">
            Admin-only user provisioning and lead reassignment controls.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Add Team Member
        </Button>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 tz-animate-enter">
          {users.map((u) => (
            <Card key={u.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle>{u.full_name}</CardTitle>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {u.designation || (u.role === 'admin' ? 'Managing Director' : 'Sales Executive')}
                    </p>
                  </div>
                  <Badge variant={u.is_active ? 'default' : 'secondary'}>
                    {u.is_active ? 'Active' : 'Disabled'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-slate-600">
                <div>
                  <span className="text-slate-400">Role:</span>{' '}
                  <strong className="uppercase">{u.role.replace('_', ' ')}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Business Email:</span> {u.contact_email}
                </div>
                <div>
                  <span className="text-slate-400">Login ID:</span>{' '}
                  <span className="font-mono">{u.auth_email}</span>
                </div>
                <div>
                  <span className="text-slate-400">Mobile:</span>{' '}
                  <span className="font-mono">{u.phone_e164 || '—'}</span>
                </div>

                {u.id !== currentAdmin?.id && (
                  <div className="pt-3 border-t flex gap-2">
                    {u.is_active ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-rose-700 border-rose-200 hover:bg-rose-50"
                        onClick={() => {
                          setDeactivateTarget(u);
                          const fallback = users.find((x) => x.is_active && x.id !== u.id);
                          setReassignToId(fallback?.id || '');
                        }}
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Deactivate & Reassign
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        disabled={busy}
                        onClick={() => handleReactivate(u)}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Reactivate
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Sales Team Member</DialogTitle>
            <DialogDescription>
              Provisioned securely via server-side Supabase Admin API.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onCreateUser)} className="space-y-3">
            <div className="space-y-1">
              <Label>Full Name *</Label>
              <Input {...form.register('full_name')} placeholder="e.g. Karthik R" />
              {form.formState.errors.full_name && (
                <p className="text-xs text-rose-600">{form.formState.errors.full_name.message}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Designation</Label>
                <Input {...form.register('designation')} />
              </div>
              <div className="space-y-1">
                <Label>Role</Label>
                <NativeSelect {...form.register('role')}>
                  <option value="sales_executive">Sales Executive</option>
                  <option value="admin">Admin</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Business Contact Email *</Label>
              <Input {...form.register('contact_email')} placeholder="teeszoneoffice@gmail.com" />
              {form.formState.errors.contact_email && (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.contact_email.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Unique Login Email *</Label>
              <Input {...form.register('auth_email')} placeholder="karthik.sales@teeszone.internal" />
              {form.formState.errors.auth_email && (
                <p className="text-xs text-rose-600">{form.formState.errors.auth_email.message}</p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Mobile Number (+91)</Label>
              <Input {...form.register('phone_raw')} placeholder="+91 98765 43210" />
            </div>
            <div className="space-y-1">
              <Label>Temporary Password *</Label>
              <Input type="password" {...form.register('password')} />
              {form.formState.errors.password && (
                <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Create User
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate & Reassign Modal */}
      <Dialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deactivate {deactivateTarget?.full_name}</DialogTitle>
            <DialogDescription>
              All active leads owned by this user will be reassigned before disabling login access.
              Historical activities remain preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Reassign Active Leads To</Label>
              <NativeSelect
                value={reassignToId}
                onChange={(e) => setReassignToId(e.target.value)}
              >
                {activeOthers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.full_name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeactivateTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={busy || !reassignToId}
                onClick={handleDeactivateConfirm}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Deactivate & Reassign
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
