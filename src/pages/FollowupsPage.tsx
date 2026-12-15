import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatInTimeZone } from 'date-fns-tz';
import {
  Phone,
  MessageSquare,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  CalendarCheck,
  Clock,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { activitiesService } from '@/services/activities.service';
import {
  APP_TIMEZONE,
  buildTelLink,
  buildWhatsAppLink,
  formatDateTimeIST,
  getFollowupUrgencyClasses,
} from '@/lib/utils';
import type { LeadWithOwner } from '@/types/crm.types';
import { BackButton } from '@/components/layout/BackButton';
import { LeadStatusBadge } from '@/components/leads/LeadStatusBadge';
import { CompleteFollowupModal } from '@/components/followups/CompleteFollowupModal';
import { StatusTransitionModal } from '@/components/leads/StatusTransitionModal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type FollowupTab = 'overdue' | 'today' | 'upcoming';

export function FollowupsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<FollowupTab>('today');
  const [selectedForComplete, setSelectedForComplete] = useState<LeadWithOwner | null>(null);
  const [selectedForStatus, setSelectedForStatus] = useState<LeadWithOwner | null>(null);

  const {
    data: leads = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['followups'],
    queryFn: () => activitiesService.listActiveFollowups(),
  });

  const todayIST = formatInTimeZone(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');

  const overdueLeads = leads.filter((l) => {
    if (!l.next_follow_up_at) return false;
    const d = formatInTimeZone(new Date(l.next_follow_up_at), APP_TIMEZONE, 'yyyy-MM-dd');
    return d < todayIST;
  });

  const todayLeads = leads.filter((l) => {
    if (!l.next_follow_up_at) return false;
    const d = formatInTimeZone(new Date(l.next_follow_up_at), APP_TIMEZONE, 'yyyy-MM-dd');
    return d === todayIST;
  });

  const upcomingLeads = leads.filter((l) => {
    if (!l.next_follow_up_at) return false;
    const d = formatInTimeZone(new Date(l.next_follow_up_at), APP_TIMEZONE, 'yyyy-MM-dd');
    return d > todayIST;
  });

  const currentList =
    activeTab === 'overdue' ? overdueLeads : activeTab === 'today' ? todayLeads : upcomingLeads;

  const urgencyLabel =
    activeTab === 'overdue' ? 'Overdue' : activeTab === 'today' ? 'Due Today' : 'Upcoming';

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['followups'] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  return (
    <div className="space-y-4 tz-animate-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <BackButton fallbackTo="/dashboard" label="Back" />
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">Follow-up Workspace</h1>
          <p className="text-sm text-slate-500">
            Every active lead has a scheduled next action (Asia/Kolkata).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="self-start sm:self-auto">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Section Tabs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('overdue')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-2.5 sm:p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'overdue'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>Overdue</span>
          </span>
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
            {overdueLeads.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-2.5 sm:p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'today'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <CalendarCheck className="h-4 w-4 text-amber-600 shrink-0" />
            <span>Today</span>
          </span>
          <span className="rounded-full bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">
            {todayLeads.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-2.5 sm:p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'upcoming'
              ? 'border-teal-300 bg-teal-50 text-teal-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <Clock className="h-4 w-4 text-teal-700 shrink-0" />
            <span>Upcoming</span>
          </span>
          <span className="rounded-full bg-teal-700 px-2 py-0.5 text-xs font-bold text-white">
            {upcomingLeads.length}
          </span>
        </button>
      </div>

      {isError && (
        <div className="rounded-md border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error instanceof Error ? error.message : 'Failed to load follow-ups'}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-44 w-full" />
          ))}
        </div>
      ) : currentList.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-slate-500">
            No {activeTab} follow-ups right now.
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Mobile borderless list (< md) */}
          <div className="divide-y divide-slate-200 rounded-lg bg-white md:hidden">
            {currentList.map((lead) => (
              <div key={lead.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      to={`/leads/${lead.id}`}
                      className="text-base font-semibold text-slate-900 hover:underline break-words block"
                    >
                      {lead.company_name}
                    </Link>
                    <p className="text-xs text-slate-600 break-words">
                      {lead.contact_person} • <span className="font-mono">{lead.mobile_e164}</span>
                    </p>
                  </div>
                  <LeadStatusBadge status={lead.status} />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 font-medium ${getFollowupUrgencyClasses(
                      activeTab
                    )}`}
                  >
                    {urgencyLabel}: {formatDateTimeIST(lead.next_follow_up_at)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                    <UserCheck className="h-3 w-3 shrink-0 text-slate-500" />
                    Assigned To: {lead.owner?.full_name || 'Unassigned'}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    <span className="text-slate-400">Qty:</span>{' '}
                    <strong className="text-slate-900">
                      {lead.expected_quantity.toLocaleString('en-IN')} pcs
                    </strong>{' '}
                    • <span className="text-slate-400">Interest:</span>{' '}
                    <span>{lead.product_interest.join(', ')}</span>
                  </p>
                  {lead.remarks && (
                    <p className="text-slate-600 break-words">
                      <span className="text-slate-400">Notes:</span> {lead.remarks}
                    </p>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <a
                      href={buildTelLink(lead.mobile_e164)}
                      className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-slate-700 active:opacity-70 min-h-[44px]"
                    >
                      <Phone className="h-4 w-4" />
                      Call
                    </a>
                    <a
                      href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-emerald-700 active:opacity-70 min-h-[44px]"
                    >
                      <MessageSquare className="h-4 w-4" />
                      WhatsApp
                    </a>
                    <Link
                      to={`/leads/${lead.id}`}
                      className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-[#8A122B] active:opacity-70 min-h-[44px]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Open
                    </Link>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      onClick={() => setSelectedForComplete(lead)}
                      className="col-span-2"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Complete & Schedule Next
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedForStatus(lead)}
                      className="col-span-2"
                    >
                      Update Status
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Table View (>= md) */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Company & Contact</th>
                    <th className="px-4 py-3">Assigned To</th>
                    <th className="px-4 py-3">Product & Qty</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Follow-up (IST)</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {currentList.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="font-semibold text-slate-900 hover:underline block"
                        >
                          {lead.company_name}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {lead.contact_person} • <span className="font-mono">{lead.mobile_e164}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                          <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {lead.owner?.full_name || 'Unassigned'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        <div>{lead.product_interest.join(', ')}</div>
                        <div className="text-slate-500">
                          {lead.expected_quantity.toLocaleString('en-IN')} pcs
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <LeadStatusBadge status={lead.status} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${getFollowupUrgencyClasses(
                            activeTab
                          )}`}
                        >
                          {formatDateTimeIST(lead.next_follow_up_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button asChild size="sm" variant="outline">
                            <a href={buildTelLink(lead.mobile_e164)} title="Call">
                              <Phone className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          >
                            <a
                              href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="WhatsApp"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                          <Button size="sm" onClick={() => setSelectedForComplete(lead)}>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Complete
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedForStatus(lead)}
                          >
                            Status
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {selectedForComplete && (
        <CompleteFollowupModal
          lead={selectedForComplete}
          open={Boolean(selectedForComplete)}
          onOpenChange={(o) => !o && setSelectedForComplete(null)}
          onSuccess={refreshAll}
        />
      )}

      {selectedForStatus && (
        <StatusTransitionModal
          lead={selectedForStatus}
          open={Boolean(selectedForStatus)}
          onOpenChange={(o) => !o && setSelectedForStatus(null)}
          onSuccess={refreshAll}
        />
      )}
    </div>
  );
}
