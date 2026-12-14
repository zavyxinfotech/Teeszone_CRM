import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Plus,
  Search,
  LayoutList,
  Kanban,
  RotateCcw,
  Phone,
  MessageSquare,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { leadsService } from '@/services/leads.service';
import { usersService } from '@/services/users.service';
import {
  buildTelLink,
  buildWhatsAppLink,
  formatDateTimeIST,
  formatINR,
} from '@/lib/utils';
import { ALL_STATUSES, LEAD_SOURCES, PRODUCT_CATEGORIES } from '@/types/crm.types';
import type { LeadSource, LeadStatus } from '@/types/database.types';
import { LeadStatusBadge } from '@/components/leads/LeadStatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function LeadsPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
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
  const [sortBy, setSortBy] = useState<'created_at' | 'next_follow_up_at' | 'expected_quantity' | 'company_name'>('created_at');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q !== null && q !== searchInput) {
      setSearchInput(q);
      setDebouncedSearch(q);
    }
  }, [searchParams]);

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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">
            {isAdmin ? 'All Sales Leads' : 'My Leads'}
          </h1>
          <p className="text-sm text-slate-500">
            {totalCount} {totalCount === 1 ? 'lead' : 'leads'} matching your current view
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-md border bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list' ? 'bg-brand-navy text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium ${
                viewMode === 'pipeline'
                  ? 'bg-brand-navy text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Pipeline
            </button>
          </div>

          <Button asChild>
            <Link to="/leads/new">
              <Plus className="h-4 w-4" />
              Add New Lead
            </Link>
          </Button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <Card>
        <CardContent className="p-3 md:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by company, contact person, or mobile..."
                className="pl-9"
              />
            </div>

            <div className="flex gap-2">
              <NativeSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as LeadStatus | 'ALL' | 'ACTIVE');
                  setPage(1);
                }}
                className="w-40"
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
                className="shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t">
              {isAdmin && (
                <NativeSelect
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
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer px-1">
                  <input
                    type="checkbox"
                    checked={includeArchived}
                    onChange={(e) => {
                      setIncludeArchived(e.target.checked);
                      setPage(1);
                    }}
                    className="h-4 w-4 rounded"
                  />
                  Include Archived Leads
                </label>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Error State */}
      {isError && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="p-4 flex items-center justify-between">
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
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <p className="text-base font-medium text-slate-900">No leads found</p>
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
          {/* Mobile Card View (< md) */}
          <div className="space-y-3 md:hidden">
            {leads.map((lead) => (
              <Card key={lead.id} className="overflow-hidden">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/leads/${lead.id}`}
                        className="font-semibold text-slate-900 hover:underline block truncate"
                      >
                        {lead.company_name}
                      </Link>
                      <p className="text-xs text-slate-500 truncate">
                        {lead.contact_person} • {lead.city}
                      </p>
                    </div>
                    <LeadStatusBadge status={lead.status} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">Qty:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {lead.expected_quantity.toLocaleString('en-IN')} pcs
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Owner:</span>{' '}
                      <span className="font-medium text-slate-900">
                        {lead.owner?.full_name || '—'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-slate-400">Products:</span>{' '}
                      <span>{lead.product_interest.join(', ')}</span>
                    </div>
                    {lead.next_follow_up_at && (
                      <div className="col-span-2">
                        <span className="text-slate-400">Next Follow-up:</span>{' '}
                        <span className="font-medium text-slate-900">
                          {formatDateTimeIST(lead.next_follow_up_at)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t">
                    <a
                      href={buildTelLink(lead.mobile_e164)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Call
                    </a>
                    <a
                      href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-100 min-h-[44px]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                    <Button asChild size="sm" variant="default" className="flex-1">
                      <Link to={`/leads/${lead.id}`}>Open</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Desktop / Tablet Table View (>= md) */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('company_name')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                      >
                        Company / Contact <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Mobile & City</th>
                    <th className="px-4 py-3">Product Interest</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('expected_quantity')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                      >
                        Qty <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('next_follow_up_at')}
                        className="inline-flex items-center gap-1 font-semibold hover:text-slate-900"
                      >
                        Next Follow-up <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    {isAdmin && <th className="px-4 py-3">Owner</th>}
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {leads.map((lead) => (
                    <tr key={lead.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          to={`/leads/${lead.id}`}
                          className="font-semibold text-slate-900 hover:underline block"
                        >
                          {lead.company_name}
                        </Link>
                        <span className="text-xs text-slate-500">{lead.contact_person}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs text-slate-800">{lead.mobile_e164}</div>
                        <div className="text-xs text-slate-500">{lead.city}</div>
                      </td>
                      <td className="px-4 py-3 max-w-[200px]">
                        <div className="truncate text-xs text-slate-700">
                          {lead.product_interest.join(', ')}
                        </div>
                        <div className="text-[11px] text-slate-400">{lead.source}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {lead.expected_quantity.toLocaleString('en-IN')}
                        {lead.final_order_value ? (
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            {formatINR(lead.final_order_value)}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <LeadStatusBadge status={lead.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {lead.next_follow_up_at ? formatDateTimeIST(lead.next_follow_up_at) : '—'}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {lead.owner?.full_name || '—'}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <a
                            href={buildTelLink(lead.mobile_e164)}
                            title="Call"
                            className="p-1.5 rounded hover:bg-slate-100 text-slate-600"
                          >
                            <Phone className="h-4 w-4" />
                          </a>
                          <a
                            href={buildWhatsAppLink(lead.whatsapp_e164 || lead.mobile_e164)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="WhatsApp"
                            className="p-1.5 rounded hover:bg-emerald-50 text-emerald-700"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </a>
                          <Button asChild size="sm" variant="outline">
                            <Link to={`/leads/${lead.id}`}>View</Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Pagination */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Rows per page:</span>
              <NativeSelect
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
                className="w-72 shrink-0 rounded-lg border bg-slate-100/70 p-3 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between">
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
                        className="block rounded-md border bg-white p-3 shadow-xs hover:border-brand-navy transition-colors space-y-1.5"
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
    </div>
  );
}
