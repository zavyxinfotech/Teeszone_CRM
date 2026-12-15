import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  LayoutList,
  Kanban,
  RotateCcw,
  Phone,
  MessageCircle,
  Eye,
  Trash2,
  Download,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { leadsService } from '@/services/leads.service';
import { usersService } from '@/services/users.service';
import { downloadLeadsFile } from '@/lib/leadExport';
import {
  buildTelLink,
  buildWhatsAppLink,
  formatDateTimeIST,
  formatINR,
} from '@/lib/utils';
import { ALL_STATUSES, LEAD_SOURCES, PRODUCT_CATEGORIES } from '@/types/crm.types';
import type { LeadSource, LeadStatus } from '@/types/database.types';
import type { LeadWithOwner } from '@/types/crm.types';
import { LeadStatusBadge } from '@/components/leads/LeadStatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Reveal } from '@/components/ui/Reveal';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function LeadsPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'list' | 'pipeline'>('list');
  const [showFilters, setShowFilters] = useState(false);

  const [searchInput, setSearchInput] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');

  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'ALL' | 'ACTIVE'>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<LeadSource | 'ALL'>('ALL');
  const [productFilter, setProductFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string>('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState<
    'created_at' | 'next_follow_up_at' | 'expected_quantity' | 'company_name'
  >('created_at');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Feedback banner state
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Delete (archive) confirmation state
  const [leadToDelete, setLeadToDelete] = useState<LeadWithOwner | null>(null);

  // Export modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<'CURRENT' | LeadStatus>('CURRENT');
  const [exportFormat, setExportFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const urlQuery = searchParams.get('q');
  useEffect(() => {
    if (urlQuery !== null) {
      setSearchInput(urlQuery);
      setDebouncedSearch(urlQuery);
    }
  }, [urlQuery]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: owners = [] } = useQuery({
    queryKey: ['active-owners'],
    queryFn: () => usersService.listActiveOwners(),
    enabled: isAdmin,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      'leads',
      debouncedSearch,
      statusFilter,
      ownerFilter,
      sourceFilter,
      productFilter,
      cityFilter,
      includeArchived,
      sortBy,
      sortAsc,
      page,
      viewMode === 'pipeline' ? 100 : pageSize,
    ],
    queryFn: () =>
      leadsService.listLeads({
        search: debouncedSearch,
        status: statusFilter,
        assignedTo: ownerFilter,
        source: sourceFilter,
        productInterest: productFilter,
        city: cityFilter,
        includeArchived: isAdmin && includeArchived,
        sortBy,
        sortAsc,
        page: viewMode === 'pipeline' ? 1 : page,
        pageSize: viewMode === 'pipeline' ? 100 : pageSize,
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => leadsService.archiveLead(id),
    onSuccess: () => {
      const name = leadToDelete?.company_name || 'Lead';
      setLeadToDelete(null);
      setFeedback({ type: 'success', message: `"${name}" has been archived.` });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to delete lead.',
      });
    },
  });

  const leads = data?.data || [];
  const totalCount = data?.count || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('ALL');
    setOwnerFilter('ALL');
    setSourceFilter('ALL');
    setProductFilter('ALL');
    setCityFilter('');
    setIncludeArchived(false);
    setSortBy('created_at');
    setSortAsc(false);
    setPage(1);
    setSearchParams({});
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortAsc((p) => !p);
    } else {
      setSortBy(col);
      setSortAsc(col === 'company_name' || col === 'next_follow_up_at');
    }
  };

  const handleExportSubmit = async () => {
    setExporting(true);
    setExportNotice(null);
    try {
      const effectiveStatus = exportStatus === 'CURRENT' ? statusFilter : exportStatus;
      const exportLeads = await leadsService.listLeadsForExport({
        search: debouncedSearch,
        status: effectiveStatus,
        assignedTo: ownerFilter,
        source: sourceFilter,
        productInterest: productFilter,
        city: cityFilter,
        includeArchived: isAdmin && includeArchived,
        sortBy,
        sortAsc,
      });

      const statusLabel =
        exportStatus === 'CURRENT'
          ? statusFilter === 'ALL'
            ? 'all'
            : statusFilter
          : exportStatus;

      const result = downloadLeadsFile(exportLeads, {
        statusLabel,
        format: exportFormat,
      });

      if (result.exportedCount === 0) {
        setExportNotice('No leads match the selected status and active filters.');
        return;
      }

      setExportOpen(false);
      setFeedback({
        type: 'success',
        message: `Exported ${result.exportedCount} ${
          result.exportedCount === 1 ? 'lead' : 'leads'
        } to ${result.filename}.`,
      });
    } catch (err) {
      setExportNotice(err instanceof Error ? err.message : 'Failed to export leads.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 tz-animate-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isAdmin ? 'All Sales Leads' : 'My Leads'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {totalCount} {totalCount === 1 ? 'lead' : 'leads'} matching your current view
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'list'
                  ? 'bg-[#8A122B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                viewMode === 'pipeline'
                  ? 'bg-[#8A122B] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Pipeline
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setExportNotice(null);
              setExportOpen(true);
            }}
            aria-label="Export leads"
          >
            <Download className="h-4 w-4" />
            Export
          </Button>

          <Button asChild size="sm" className="flex-1 sm:flex-initial">
            <Link to="/leads/new">
              <Plus className="h-4 w-4" />
              Add New Lead
            </Link>
          </Button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span className="break-words">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-medium underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <Reveal>
        <Card>
          <CardContent className="p-3 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by company, contact person, or mobile..."
                  className="pl-10"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <NativeSelect
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as LeadStatus | 'ALL' | 'ACTIVE');
                    setPage(1);
                  }}
                  className="flex-1 sm:w-44"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active Pipeline</option>
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </NativeSelect>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowFilters((p) => !p)}
                  className="shrink-0"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span className="hidden sm:inline">Filters</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetFilters}
                  title="Reset filters"
                  aria-label="Reset filters"
                  className="shrink-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {showFilters && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                {isAdmin && (
                  <NativeSelect
                    aria-label="Filter by salesperson"
                    value={ownerFilter}
                    onChange={(e) => {
                      setOwnerFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ALL">All Salespeople</option>
                    {owners.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.full_name}
                      </option>
                    ))}
                  </NativeSelect>
                )}

                <NativeSelect
                  aria-label="Filter by lead source"
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value as LeadSource | 'ALL');
                    setPage(1);
                  }}
                >
                  <option value="ALL">All Lead Sources</option>
                  {LEAD_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </NativeSelect>

                <NativeSelect
                  aria-label="Filter by product"
                  value={productFilter}
                  onChange={(e) => {
                    setProductFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="ALL">All Products</option>
                  {PRODUCT_CATEGORIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </NativeSelect>

                <Input
                  value={cityFilter}
                  onChange={(e) => {
                    setCityFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Filter by city..."
                />
                {isAdmin && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer px-1 min-h-[38px]">
                    <input
                      type="checkbox"
                      checked={includeArchived}
                      onChange={(e) => {
                        setIncludeArchived(e.target.checked);
                        setPage(1);
                      }}
                      className="h-4 w-4 rounded accent-[#8A122B]"
                    />
                    Include Archived Leads
                  </label>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </Reveal>

      {/* Error State */}
      {isError && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="p-4 flex items-center justify-between gap-2">
            <p className="text-sm text-rose-700">
              {error instanceof Error ? error.message : 'Failed to load leads'}
            </p>
            <Button size="sm" variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <Card>
          <CardContent className="p-8 sm:p-12 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No leads found</p>
            <p className="text-sm text-slate-500">
              Try adjusting your filters or create a new B2B lead.
            </p>
            <Button asChild>
              <Link to="/leads/new">
                <Plus className="h-4 w-4" />
                Add New Lead
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : viewMode === 'list' ? (
        <>
          {/* Mobile Clean List View (< md) — borderless, lightweight action icons */}
          <div className="divide-y divide-slate-100 rounded-2xl bg-white md:hidden">
            {leads.map((lead) => (
              <div key={lead.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      to={`/leads/${lead.id}`}
                      className="font-semibold text-slate-900 hover:text-[#8A122B] block break-words transition-colors"
                    >
                      {lead.company_name}
                    </Link>
                    <p className="text-xs text-slate-500 break-words">
                      {lead.contact_person} • {lead.city}
                    </p>
                  </div>
                  <LeadStatusBadge status={lead.status} />
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-600">
                  <div>
                    <span className="text-slate-400">Qty:</span>{' '}
                    <span className="font-medium text-slate-900">
                      {lead.expected_quantity.toLocaleString('en-IN')} pcs
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-400">Owner:</span>{' '}
                    <span className="font-medium text-slate-900">
                      {lead.owner?.full_name || '—'}
                    </span>
                  </div>
                  <div className="col-span-2 break-words">
                    <span className="text-slate-400">Products:</span>{' '}
                    <span>{lead.product_interest.join(', ')}</span>
                  </div>
                  {lead.next_follow_up_at && (
                    <div className="col-span-2">
                      <span className="text-slate-400">Follow-up:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {formatDateTimeIST(lead.next_follow_up_at)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Clean borderless/shadowless mobile action icons */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-1">
                    <Link
                      to={`/leads/${lead.id}`}
                      aria-label={`View ${lead.company_name}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#8A122B] active:opacity-70 min-h-[44px]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>View</span>
                    </Link>
                    <a
                      href={buildTelLink(lead.mobile_e164)}
                      aria-label={`Call ${lead.contact_person}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 active:opacity-70 min-h-[44px]"
                    >
                      <Phone className="h-4 w-4" />
                      <span>Call</span>
                    </a>
                    <a
                      href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp ${lead.contact_person}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-emerald-700 active:opacity-70 min-h-[44px]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  {isAdmin && !lead.archived_at && (
                    <button
                      type="button"
                      onClick={() => setLeadToDelete(lead)}
                      aria-label={`Delete ${lead.company_name}`}
                      className="inline-flex items-center justify-center p-2.5 text-rose-600 active:opacity-70 min-h-[44px] min-w-[44px]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Table View (>= md) */}
          <Reveal delayMs={60}>
            <Card className="hidden md:block overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50/80 border-b border-slate-200/70 text-xs uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('company_name')}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                        >
                          Company / Contact <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Mobile & City</th>
                      <th className="px-4 py-3.5">Product Interest</th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('expected_quantity')}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                        >
                          Qty <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSort('next_follow_up_at')}
                          className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                        >
                          Next Follow-up <ArrowUpDown className="h-3 w-3" />
                        </button>
                      </th>
                      {isAdmin && <th className="px-4 py-3.5">Owner</th>}
                      <th className="px-4 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {leads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-4 py-3.5">
                          <Link
                            to={`/leads/${lead.id}`}
                            className="font-semibold text-slate-900 hover:text-[#8A122B] block transition-colors"
                          >
                            {lead.company_name}
                          </Link>
                          <span className="text-xs text-slate-500">{lead.contact_person}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-mono text-xs text-slate-800">{lead.mobile_e164}</div>
                          <div className="text-xs text-slate-500">{lead.city}</div>
                        </td>
                        <td className="px-4 py-3.5 max-w-[200px]">
                          <div className="truncate text-xs text-slate-700">
                            {lead.product_interest.join(', ')}
                          </div>
                          <div className="text-[11px] text-slate-400">{lead.source}</div>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-800">
                          {lead.expected_quantity.toLocaleString('en-IN')}
                          {lead.final_order_value ? (
                            <div className="text-[11px] text-emerald-700 font-semibold">
                              {formatINR(lead.final_order_value)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5">
                          <LeadStatusBadge status={lead.status} />
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {lead.next_follow_up_at ? formatDateTimeIST(lead.next_follow_up_at) : '—'}
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                            {lead.owner?.full_name || '—'}
                          </td>
                        )}
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              to={`/leads/${lead.id}`}
                              title="View lead"
                              aria-label={`View ${lead.company_name}`}
                              className="p-2 rounded-lg hover:bg-rose-50 text-[#8A122B] transition-colors"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>
                            <a
                              href={buildTelLink(lead.mobile_e164)}
                              title="Call"
                              aria-label={`Call ${lead.contact_person}`}
                              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
                            >
                              <Phone className="h-4 w-4" />
                            </a>
                            <a
                              href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="WhatsApp"
                              aria-label={`WhatsApp ${lead.contact_person}`}
                              className="p-2 rounded-lg hover:bg-emerald-50 text-emerald-700 transition-colors"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </a>
                            {isAdmin && !lead.archived_at && (
                              <button
                                type="button"
                                onClick={() => setLeadToDelete(lead)}
                                title="Archive / Delete lead"
                                aria-label={`Delete ${lead.company_name}`}
                                className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 transition-colors"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </Reveal>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Rows per page:</span>
              <NativeSelect
                aria-label="Rows per page"
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="w-20 h-8 min-h-[32px] text-xs"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </NativeSelect>
              <span>
                Page {page} of {totalPages}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </>
      ) : (
        /* Visual Pipeline Board */
        <div className="flex gap-4 overflow-x-auto pb-4">
          {ALL_STATUSES.map((colStatus) => {
            const colLeads = leads.filter((l) => l.status === colStatus);
            return (
              <div
                key={colStatus}
                className="w-72 shrink-0 rounded-2xl border border-slate-200/80 bg-slate-100/70 p-3 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <LeadStatusBadge status={colStatus} />
                  <span className="text-xs font-semibold text-slate-500">{colLeads.length}</span>
                </div>
                <div className="space-y-2.5 max-h-[65vh] overflow-y-auto">
                  {colLeads.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No leads</p>
                  ) : (
                    colLeads.map((lead) => (
                      <Link
                        key={lead.id}
                        to={`/leads/${lead.id}`}
                        className="block rounded-xl border border-slate-200/80 bg-white p-3 shadow-xs hover:border-[#8A122B] transition-colors space-y-1.5"
                      >
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {lead.company_name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {lead.contact_person} • {lead.city}
                        </p>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="font-medium text-slate-700">
                            {lead.expected_quantity.toLocaleString('en-IN')} pcs
                          </span>
                          <span className="text-slate-400 truncate max-w-[110px]">
                            {lead.owner?.full_name}
                          </span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Export Leads Dialog */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Export Leads</DialogTitle>
            <DialogDescription>
              Download leads matching your active search/filters and selected status.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="export-status">Lead Status</Label>
              <NativeSelect
                id="export-status"
                value={exportStatus}
                onChange={(e) => {
                  setExportStatus(e.target.value as 'CURRENT' | LeadStatus);
                  setExportNotice(null);
                }}
              >
                <option value="CURRENT">
                  Current Filtered View ({statusFilter === 'ALL' ? 'All Statuses' : statusFilter})
                </option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="export-format">File Format</Label>
              <NativeSelect
                id="export-format"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as 'xlsx' | 'csv')}
              >
                <option value="xlsx">Excel Workbook (.xlsx)</option>
                <option value="csv">CSV (.csv)</option>
              </NativeSelect>
            </div>

            {exportNotice && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                {exportNotice}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setExportOpen(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={exporting} onClick={handleExportSubmit}>
                <Download className="h-4 w-4" />
                {exporting ? 'Exporting...' : 'Download'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete / Archive Lead Confirmation Dialog */}
      <Dialog open={Boolean(leadToDelete)} onOpenChange={(open) => !open && setLeadToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive Lead?</DialogTitle>
            <DialogDescription>
              This will soft-delete (archive) the selected lead so it is removed from active views
              while preserving audit history.
            </DialogDescription>
          </DialogHeader>

          {leadToDelete && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm space-y-1">
              <p className="font-semibold text-slate-900">{leadToDelete.company_name}</p>
              <p className="text-xs text-slate-600">
                {leadToDelete.contact_person} • {leadToDelete.mobile_e164} • {leadToDelete.status}
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeadToDelete(null)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={() => leadToDelete && deleteMutation.mutate(leadToDelete.id)}
            >
              <Trash2 className="h-4 w-4" />
              {deleteMutation.isPending ? 'Archiving...' : 'Archive Lead'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
