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
} from 'lucide-react';
import { activitiesService } from '@/services/activities.service';
import {
  APP_TIMEZONE,
  buildTelLink,
  buildWhatsAppLink,
  formatDateTimeIST,
} from '@/lib/utils';
import type { LeadWithOwner } from '@/types/crm.types';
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

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['followups'] });
    queryClient.invalidateQueries({ queryKey: ['leads'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">Follow-up Workspace</h1>
          <p className="text-sm text-slate-500">
            Every active lead has a scheduled next action (Asia/Kolkata).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Section Tabs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('overdue')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'overdue'
              ? 'border-rose-300 bg-rose-50 text-rose-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            Overdue
          </span>
          <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
            {overdueLeads.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'today'
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <CalendarCheck className="h-4 w-4 text-amber-600" />
            Today
          </span>
          <span className="rounded-full bg-amber-600 px-2 py-0.5 text-xs font-bold text-white">
            {todayLeads.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 rounded-lg border p-3 text-left transition-colors min-h-[56px] ${
            activeTab === 'upcoming'
              ? 'border-brand-navy bg-slate-900/5 text-slate-900'
              : 'bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
            <Clock className="h-4 w-4 text-slate-600" />
            Upcoming
          </span>
          <span className="rounded-full bg-slate-700 px-2 py-0.5 text-xs font-bold text-white">
            {upcomingLeads.length}
          </span>
        </button>
      </div>

      {isError && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="p-4 text-sm text-rose-700">
            {error instanceof Error ? error.message : 'Failed to load follow-ups'}
          </CardContent>
        </Card>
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {currentList.map((lead) => (
            <Card key={lead.id} className="overflow-hidden">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={`/leads/${lead.id}`}
                      className="text-base font-semibold text-slate-900 hover:underline block truncate"
                    >
                      {lead.company_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {lead.contact_person} • <span className="font-mono">{lead.mobile_e164}</span>
                    </p>
                  </div>
                  <LeadStatusBadge status={lead.status} />
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-md p-2.5">
                  <div>
                    <span className="text-slate-400">Follow-up:</span>{' '}
                    <strong className="text-slate-900">
                      {formatDateTimeIST(lead.next_follow_up_at)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Qty:</span>{' '}
                    <strong className="text-slate-900">
                      {lead.expected_quantity.toLocaleString('en-IN')} pcs
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Executive:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {lead.owner?.full_name || '—'}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">Interest:</span>{' '}
                    <span>{lead.product_interest.join(', ')}</span>
                  </div>
                  {lead.remarks && (
                    <div className="col-span-2 text-slate-600 line-clamp-2 pt-1 border-t border-slate-200/70">
                      <span className="text-slate-400">Notes:</span> {lead.remarks}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button asChild size="sm" variant="outline">
                    <a href={buildTelLink(lead.mobile_e164)}>
                      <Phone className="h-3.5 w-3.5" />
                      Call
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
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => setSelectedForComplete(lead)}
                    className="flex-1 sm:flex-none"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Complete & Schedule
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedForStatus(lead)}
                  >
                    Status
                  </Button>
                  <Button asChild size="sm" variant="ghost">
                    <Link to={`/leads/${lead.id}`}>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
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
