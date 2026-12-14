import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { RefreshCw, Plus, AlertCircle, TrendingUp, Users, CalendarClock, IndianRupee } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { reportsService } from '@/services/reports.service';
import { formatINR, getISTDateRange } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type RangePreset = 'today' | 'week' | 'month' | 'custom';

const PIE_COLORS = ['#8F142C', '#1E293B', '#059669', '#D97706', '#B91C1C', '#475569', '#64748B'];

export function DashboardPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [preset, setPreset] = useState<RangePreset>('month');
  const [customStart, setCustomStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const range =
    preset === 'custom'
      ? {
          start: new Date(`${customStart}T00:00:00+05:30`).toISOString(),
          end: new Date(`${customEnd}T23:59:59+05:30`).toISOString(),
        }
      : getISTDateRange(preset);

  const {
    data: metrics,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard', range.start, range.end, profile?.id],
    queryFn: () => reportsService.getDashboardMetrics(range.start, range.end),
    enabled: Boolean(profile?.id),
  });

  const { data: teamPerformance = [] } = useQuery({
    queryKey: ['dashboard-team', range.start, range.end],
    queryFn: () => reportsService.getSalespersonReport(range.start, range.end),
    enabled: isAdmin,
  });

  return (
    <div className="space-y-5">
      {/* Header & Date Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-slate-900">
            {isAdmin ? 'Managing Director Dashboard' : 'Personal Sales Dashboard'}
          </h1>
          <p className="text-sm text-slate-500">
            Welcome back, {profile?.full_name}. Live pipeline & follow-up summary.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap rounded-md border bg-white p-0.5">
            {(['today', 'week', 'month', 'custom'] as RangePreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`rounded px-2.5 py-1.5 text-xs font-medium capitalize ${
                  preset === p ? 'bg-brand-navy text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : p}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-36 h-9 min-h-[36px] text-xs"
              />
              <span className="text-xs text-slate-400">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-36 h-9 min-h-[36px] text-xs"
              />
            </div>
          )}

          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button asChild size="sm">
            <Link to="/leads/new">
              <Plus className="h-4 w-4" />
              New Lead
            </Link>
          </Button>
        </div>
      </div>

      {isError && (
        <Card className="border-rose-200 bg-rose-50">
          <CardContent className="p-4 flex items-center gap-2 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>
              {error instanceof Error ? error.message : 'Unable to load dashboard metrics'}
            </span>
          </CardContent>
        </Card>
      )}

      {/* KPI Cards */}
      {isLoading || !metrics ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              title={isAdmin ? 'Total Leads (Period)' : 'My Total Leads'}
              value={metrics.total_leads}
              sub={`${metrics.new_leads_today} new today`}
              icon={Users}
            />
            <KpiCard
              title={isAdmin ? 'Active Prospects' : 'My Active Prospects'}
              value={metrics.active_prospects}
              sub={`${metrics.quotations_sent} quotations sent`}
              icon={TrendingUp}
            />
            <KpiCard
              title="Follow-ups Due Today"
              value={metrics.followups_due_today}
              sub={`${metrics.overdue_followups} overdue • ${metrics.followups_completed} completed`}
              highlight={metrics.overdue_followups > 0 ? 'warning' : undefined}
              icon={CalendarClock}
            />
            <KpiCard
              title={isAdmin ? 'Total Sales Value' : 'My Sales Value'}
              value={formatINR(metrics.total_sales_value)}
              sub={`${metrics.orders_won} won • ${metrics.orders_lost} lost • ${metrics.conversion_rate}% conv.`}
              highlight="success"
              icon={IndianRupee}
            />
          </div>

          {/* Secondary KPIs Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <MiniStat label="Overdue Follow-ups" value={metrics.overdue_followups} danger={metrics.overdue_followups > 0} />
            <MiniStat label="Upcoming Follow-ups" value={metrics.upcoming_followups} />
            <MiniStat label="Follow-ups Completed" value={metrics.followups_completed} />
            <MiniStat label="Orders Won" value={metrics.orders_won} />
            <MiniStat label="Orders Lost" value={metrics.orders_lost} />
            <MiniStat label="Conversion Rate" value={`${metrics.conversion_rate}%`} />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle>Lead Pipeline by Status</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.pipeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#8F142C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Monthly Leads & Sales Value (₹)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar yAxisId="left" dataKey="leads" name="Leads" fill="#8F142C" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="sales_value" name="Sales (₹)" fill="#059669" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Lead Source Distribution</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {metrics.sources.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-sm text-slate-400">
                    No leads in selected date range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={metrics.sources}
                        dataKey="count"
                        nameKey="source"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ source, count }) => `${source} (${count})`}
                      >
                        {metrics.sources.map((_entry, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {isAdmin && (
              <Card>
                <CardHeader>
                  <CardTitle>Salesperson Performance</CardTitle>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  {teamPerformance.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">No team activity yet.</p>
                  ) : (
                    <table className="w-full text-xs text-left">
                      <thead className="border-b text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">Executive</th>
                          <th className="py-2 px-2">Assigned</th>
                          <th className="py-2 px-2">Won</th>
                          <th className="py-2 px-2">Conv %</th>
                          <th className="py-2 pl-2 text-right">Sales Value</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {teamPerformance.map((row) => (
                          <tr key={row.executive_id}>
                            <td className="py-2.5 pr-3 font-medium text-slate-900">
                              {row.executive_name}
                            </td>
                            <td className="py-2.5 px-2">{row.leads_assigned}</td>
                            <td className="py-2.5 px-2 text-emerald-700 font-semibold">
                              {row.won_leads}
                            </td>
                            <td className="py-2.5 px-2">{row.conversion_rate}%</td>
                            <td className="py-2.5 pl-2 text-right font-semibold">
                              {formatINR(row.sales_value)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  highlight,
  icon: Icon,
}: {
  title: string;
  value: string | number;
  sub: string;
  highlight?: 'warning' | 'success';
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card
      className={
        highlight === 'warning'
          ? 'border-amber-300 bg-amber-50/40'
          : highlight === 'success'
            ? 'border-emerald-200 bg-emerald-50/30'
            : ''
      }
    >
      <CardContent className="p-4 flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-500">{title}</p>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
          <p className="text-xs text-slate-500">{sub}</p>
        </div>
        <div className="rounded-md bg-slate-100 p-2 text-slate-600">
          <Icon className="h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  );
}

function MiniStat({
  label,
  value,
  danger,
}: {
  label: string;
  value: string | number;
  danger?: boolean;
}) {
  return (
    <div
      className={`rounded-lg border p-3 ${
        danger ? 'border-rose-200 bg-rose-50' : 'bg-white'
      }`}
    >
      <p className="text-[11px] text-slate-500 truncate">{label}</p>
      <p className={`text-lg font-bold ${danger ? 'text-rose-700' : 'text-slate-900'}`}>
        {value}
      </p>
    </div>
  );
}
