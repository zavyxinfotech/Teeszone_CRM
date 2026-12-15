import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Phone,
  MessageSquare,
  Mail,
  MapPin,
  Package,
  CalendarClock,
  Edit3,
  ArrowLeft,
  Archive,
  RotateCcw,
  UserCheck,
  CheckCircle2,
  History,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { leadsService } from '@/services/leads.service';
import { activitiesService } from '@/services/activities.service';
import { usersService } from '@/services/users.service';
import { activityNoteSchema, type ActivityNoteValues } from '@/schemas/followup.schema';
import {
  buildTelLink,
  buildWhatsAppLink,
  formatDateTimeIST,
  formatINR,
} from '@/lib/utils';
import { isClosedStatus } from '@/lib/validation';
import type { ActivityType } from '@/types/database.types';
import { LeadStatusBadge } from '@/components/leads/LeadStatusBadge';
import { BackButton } from '@/components/layout/BackButton';
import { LeadForm } from '@/components/leads/LeadForm';
import { StatusTransitionModal } from '@/components/leads/StatusTransitionModal';
import { CompleteFollowupModal } from '@/components/followups/CompleteFollowupModal';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function LeadDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = profile?.role === 'admin';

  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [followupOpen, setFollowupOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [newOwnerId, setNewOwnerId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [reassigning, setReassigning] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const {
    data: lead,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['lead', id],
    queryFn: () => leadsService.getLeadById(id!),
    enabled: Boolean(id),
  });

  const { data: timeline } = useQuery({
    queryKey: ['lead-timeline', id],
    queryFn: () => activitiesService.getLeadTimeline(id!),
    enabled: Boolean(id),
  });

  const { data: activeOwners = [] } = useQuery({
    queryKey: ['active-owners'],
    queryFn: () => usersService.listActiveOwners(),
    enabled: isAdmin,
  });

  const noteForm = useForm<ActivityNoteValues>({
    resolver: zodResolver(activityNoteSchema),
    defaultValues: { activity_type: 'Call', notes: '', outcome: '' },
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['lead', id] });
    queryClient.invalidateQueries({ queryKey: ['lead-timeline', id] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['followups'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const onAddNote = async (values: ActivityNoteValues) => {
    if (!lead || !profile) return;
    setActionError(null);
    try {
      await activitiesService.addActivity({
        leadId: lead.id,
        activityType: values.activity_type as ActivityType,
        notes: values.notes,
        outcome: values.outcome,
        performedBy: profile.id,
      });
      noteForm.reset({ activity_type: 'Call', notes: '', outcome: '' });
      refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to log interaction');
    }
  };

  const handleReassign = async () => {
    if (!lead || !newOwnerId) return;
    setReassigning(true);
    setActionError(null);
    try {
      await leadsService.reassignLead(lead.id, newOwnerId, reassignReason);
      setReassignOpen(false);
      setReassignReason('');
      refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to reassign lead');
    } finally {
      setReassigning(false);
    }
  };

  const handleArchive = async () => {
    if (!lead || !isAdmin) return;
    if (!window.confirm(`Archive ${lead.company_name}? Lead history will remain preserved.`)) {
      return;
    }
    setArchiving(true);
    try {
      await leadsService.archiveLead(lead.id);
      refreshAll();
      navigate('/leads');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to archive lead');
      setArchiving(false);
    }
  };

  const handleRestore = async () => {
    if (!lead || !isAdmin) return;
    setArchiving(true);
    setActionError(null);
    try {
      await leadsService.restoreLead(lead.id);
      refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to restore lead');
    } finally {
      setArchiving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !lead) {
    return (
      <Card className="border-rose-200 bg-rose-50">
        <CardContent className="p-6 space-y-3">
          <p className="text-sm font-medium text-rose-800">
            {error instanceof Error ? error.message : 'Lead not found or access denied.'}
          </p>
          <Button variant="outline" onClick={() => navigate('/leads')}>
            <ArrowLeft className="h-4 w-4" />
            Back to Leads
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isClosed = isClosedStatus(lead.status);

  return (
    <div className="space-y-5 tz-animate-enter">
      {/* Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <BackButton fallbackTo="/leads" label="Back to Leads" />
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900">{lead.company_name}</h1>
            <LeadStatusBadge status={lead.status} />
          </div>
          <p className="text-sm text-slate-500">
            {lead.contact_person} • Owner: <strong>{lead.owner?.full_name || '—'}</strong> •
            Created {formatDateTimeIST(lead.created_at)}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button asChild variant="outline" size="sm">
            <a href={buildTelLink(lead.mobile_e164)}>
              <Phone className="h-4 w-4" />
              Call
            </a>
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          >
            <a
              href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageSquare className="h-4 w-4" />
              WhatsApp
            </a>
          </Button>
          {!isClosed && (
            <Button size="sm" onClick={() => setFollowupOpen(true)}>
              <CheckCircle2 className="h-4 w-4" />
              Complete Follow-up
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setStatusOpen(true)}>
            Update Status
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-4 w-4" />
            Edit
          </Button>
          {isAdmin && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setNewOwnerId(lead.assigned_to);
                  setReassignOpen(true);
                }}
              >
                <UserCheck className="h-4 w-4" />
                Reassign
              </Button>
              {lead.archived_at ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                  onClick={handleRestore}
                  disabled={archiving}
                >
                  <RotateCcw className="h-4 w-4" />
                  Restore
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-rose-700 border-rose-200 hover:bg-rose-50"
                  onClick={handleArchive}
                  disabled={archiving}
                >
                  <Archive className="h-4 w-4" />
                  Archive
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left Column: Details */}
        <div className="space-y-5 lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Customer & Contact</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center gap-2.5 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="font-mono">{lead.mobile_e164}</span>
              </div>
              {lead.whatsapp_e164 && (
                <div className="flex items-center gap-2.5 text-slate-700">
                  <MessageSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span className="font-mono">{lead.whatsapp_e164}</span>
                </div>
              )}
              {lead.email && (
                <div className="flex items-center gap-2.5 text-slate-700">
                  <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                  <span className="truncate">{lead.email}</span>
                </div>
              )}
              <div className="flex items-center gap-2.5 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
                <span>{lead.city}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Requirement & Deal Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Product Interest</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {lead.product_interest.map((p) => (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                    >
                      <Package className="h-3 w-3" />
                      {p}
                    </span>
                  ))}
                </div>
                {lead.custom_product_interest && (
                  <p className="mt-1 text-xs text-slate-600">
                    Custom: {lead.custom_product_interest}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                <div>
                  <p className="text-xs text-slate-400">Expected Qty</p>
                  <p className="font-semibold text-slate-900">
                    {lead.expected_quantity.toLocaleString('en-IN')} pcs
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Lead Source</p>
                  <p className="font-medium text-slate-900">{lead.source}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Expected Value</p>
                  <p className="font-medium text-slate-900">
                    {lead.expected_order_value ? formatINR(lead.expected_order_value) : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Quotation Ref</p>
                  <p className="font-medium text-slate-900">{lead.quotation_reference || '—'}</p>
                </div>
              </div>

              {lead.status === 'Won' && (
                <div className="rounded-md bg-emerald-50 border border-emerald-200 p-3 space-y-1">
                  <p className="text-xs font-medium text-emerald-700">Order Won</p>
                  <p className="text-lg font-bold text-emerald-900">
                    {formatINR(lead.final_order_value)}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Converted: {formatDateTimeIST(lead.won_at)}
                  </p>
                </div>
              )}

              {lead.status === 'Lost' && (
                <div className="rounded-md bg-rose-50 border border-rose-200 p-3 space-y-1">
                  <p className="text-xs font-medium text-rose-700">Lost Reason</p>
                  <p className="text-sm font-semibold text-rose-900">{lead.lost_reason}</p>
                  <p className="text-xs text-rose-700">Closed: {formatDateTimeIST(lead.lost_at)}</p>
                </div>
              )}

              {lead.status === 'Not Interested' && (
                <div className="rounded-md bg-slate-100 border border-slate-200 p-3 space-y-1">
                  <p className="text-xs font-medium text-slate-600">Not Interested Reason</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {lead.not_interested_reason}
                  </p>
                </div>
              )}

              {!isClosed && (
                <div className="flex items-center gap-2 pt-2 border-t text-xs">
                  <CalendarClock className="h-4 w-4 text-brand-amber shrink-0" />
                  <div>
                    <span className="text-slate-500">Next Follow-up: </span>
                    <strong className="text-slate-900">
                      {formatDateTimeIST(lead.next_follow_up_at)}
                    </strong>
                  </div>
                </div>
              )}

              {lead.remarks && (
                <div className="pt-2 border-t">
                  <p className="text-xs text-slate-400">Initial Remarks</p>
                  <p className="mt-1 text-xs text-slate-700 whitespace-pre-wrap">{lead.remarks}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Record Interaction + Timeline */}
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Record Customer Interaction</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={noteForm.handleSubmit(onAddNote)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <NativeSelect {...noteForm.register('activity_type')}>
                    <option value="Call">Call</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Email">Email</option>
                    <option value="Meeting">Meeting</option>
                    <option value="Quotation">Quotation</option>
                    <option value="Note">Note</option>
                  </NativeSelect>
                  <Input
                    placeholder="Outcome (optional, e.g. Sent sample catalog)"
                    {...noteForm.register('outcome')}
                  />
                </div>
                <Textarea
                  placeholder="Write interaction details... (saved permanently to history)"
                  {...noteForm.register('notes')}
                />
                {noteForm.formState.errors.notes && (
                  <p className="text-xs text-rose-600">{noteForm.formState.errors.notes.message}</p>
                )}
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={noteForm.formState.isSubmitting}>
                    {noteForm.formState.isSubmitting && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Log Interaction
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-500" />
                Interaction & Status Timeline
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {!timeline || (timeline.activities.length === 0 && timeline.statusHistory.length === 0) ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No interactions recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {timeline.activities.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-md border border-slate-200 bg-slate-50/50 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center rounded bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-800">
                          {act.activity_type}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatDateTimeIST(act.created_at)} • {act.author?.full_name || 'User'}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 whitespace-pre-wrap">{act.notes}</p>
                      {act.outcome && (
                        <p className="text-xs text-slate-500">Outcome: {act.outcome}</p>
                      )}
                      {act.scheduled_at && (
                        <p className="text-xs text-slate-500">
                          Follow-up Date: {formatDateTimeIST(act.scheduled_at)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {timeline && timeline.statusHistory.length > 0 && (
                <div className="pt-4 border-t space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status History
                  </p>
                  <div className="space-y-2">
                    {timeline.statusHistory.map((sh) => (
                      <div
                        key={sh.id}
                        className="flex items-center justify-between gap-2 text-xs text-slate-600"
                      >
                        <div>
                          {sh.old_status ? `${sh.old_status} → ` : ''}
                          <strong className="text-slate-900">{sh.new_status}</strong>
                          {sh.change_reason ? ` (${sh.change_reason})` : ''}
                        </div>
                        <span className="text-slate-400 shrink-0">
                          {formatDateTimeIST(sh.created_at)} • {sh.author?.full_name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {timeline && timeline.auditLogs.length > 0 && (
                <div className="pt-4 border-t space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Audit History
                  </p>
                  <div className="space-y-1.5">
                    {timeline.auditLogs.slice(0, 10).map((log) => (
                      <div key={log.id} className="text-[11px] text-slate-500 flex justify-between">
                        <span>{log.action}</span>
                        <span>{formatDateTimeIST(log.created_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Edit Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Edit Lead</DialogTitle>
            <DialogDescription>{lead.company_name}</DialogDescription>
          </DialogHeader>
          <LeadForm
            existingLead={lead}
            onSuccess={() => {
              setEditOpen(false);
              refreshAll();
            }}
            onCancel={() => setEditOpen(false)}
          />
        </DialogContent>
      </Dialog>

      {/* Status Transition Modal */}
      <StatusTransitionModal
        lead={lead}
        open={statusOpen}
        onOpenChange={setStatusOpen}
        onSuccess={refreshAll}
      />

      {/* Complete Follow-up Modal */}
      <CompleteFollowupModal
        lead={lead}
        open={followupOpen}
        onOpenChange={setFollowupOpen}
        onSuccess={refreshAll}
      />

      {/* Admin Reassign Modal */}
      {isAdmin && (
        <Dialog open={reassignOpen} onOpenChange={setReassignOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reassign Lead</DialogTitle>
              <DialogDescription>
                Transfer ownership of {lead.company_name} to another active team member.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reassign-owner">New Lead Owner</Label>
                <NativeSelect
                  id="reassign-owner"
                  value={newOwnerId}
                  onChange={(e) => setNewOwnerId(e.target.value)}
                >
                  {activeOwners.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.full_name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reassign-reason">Reason (Optional)</Label>
                <Input
                  id="reassign-reason"
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  placeholder="e.g. Territory balancing"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setReassignOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleReassign} disabled={reassigning}>
                  {reassigning && <Loader2 className="h-4 w-4 animate-spin" />}
                  Confirm Reassignment
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
