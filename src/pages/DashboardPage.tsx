import { useEffect, useState } from 'react';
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
import {
  RefreshCw,
  Plus,
  AlertCircle,
  TrendingUp,
  Users,
  CalendarClock,
  IndianRupee,
  Clock,
  Calendar,
  CheckCircle2,
  Trophy,
  XCircle,
  Percent,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { reportsService } from '@/services/reports.service';
import { formatINR, getISTDateRange } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Reveal } from '@/components/ui/Reveal';

type RangePreset = 'today' | 'week' | 'month' | 'custom';

const PIE_COLORS = ['#8A122B', '#1E293B', '#059669', '#D97706', '#B91C1C', '#475569', '#64748B'];

export function DashboardPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const [isMobileChart, setIsMobileChart] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsMobileChart(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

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
    <div className="space-y-5 tz-animate-enter">
      {/* Header & Date Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {isAdmin ? 'Managing Director Dashboard' : 'Personal Sales Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Welcome back, {profile?.full_name}. Live pipeline & follow-up summary.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="grid grid-cols-4 sm:inline-flex rounded-xl border border-slate-200/80 bg-white p-1 shadow-xs">
            {(['today', 'week', 'month', 'custom'] as RangePreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPreset(p)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-all ${
                  preset === p
                    ? 'bg-[#8A122B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
                className="w-36 h-9 min-h-[38px] text-xs"
              />
              <span className="text-xs text-slate-400">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-36 h-9 min-h-[38px] text-xs"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              aria-label="Refresh dashboard"
              className="shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button asChild size="sm" className="flex-1 sm:flex-initial">
              <Link to="/leads/new">
                <Plus className="h-4 w-4" />
                New Lead
              </Link>
            </Button>
          </div>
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
            <Skeleton key={i} className="h-24 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <>
          <Reveal>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              <KpiCard
                title={isAdmin ? 'Total Leads (Period)' : 'My Total Leads'}
                value={metrics.total_leads}
                sub={`${metrics.new_leads_today} new today`}
                icon={Users}
                tone="rose"
              />
              <KpiCard
                title={isAdmin ? 'Active Prospects' : 'My Active Prospects'}
                value={metrics.active_prospects}
                sub={`${metrics.quotations_sent} quotations sent`}
                icon={TrendingUp}
                tone="emerald"
              />
              <KpiCard
                title="Follow-ups Due Today"
                value={metrics.followups_due_today}
                sub={`${metrics.overdue_followups} overdue • ${metrics.followups_completed} completed`}
                icon={CalendarClock}
                tone={metrics.overdue_followups > 0 ? 'amber' : 'sky'}
              />
              <KpiCard
                title={isAdmin ? 'Total Sales Value' : 'My Sales Value'}
                value={formatINR(metrics.total_sales_value)}
                sub={`${metrics.orders_won} won • ${metrics.orders_lost} lost • ${metrics.conversion_rate}% conv.`}
                icon={IndianRupee}
                tone="green"
              />
            </div>
          </Reveal>

          {/* Secondary KPIs Row */}
          <Reveal delayMs={60}>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
              <MiniStat
                label="Overdue Follow-ups"
                value={metrics.overdue_followups}
                icon={Clock}
                tone={metrics.overdue_followups > 0 ? 'danger' : 'purple'}
              />
              <MiniStat
                label="Upcoming Follow-ups"
                value={metrics.upcoming_followups}
                icon={Calendar}
                tone="indigo"
              />
              <MiniStat
                label="Follow-ups Completed"
                value={metrics.followups_completed}
                icon={CheckCircle2}
                tone="emerald"
              />
              <MiniStat
                label="Orders Won"
                value={metrics.orders_won}
                icon={Trophy}
                tone="green"
              />
              <MiniStat
                label="Orders Lost"
                value={metrics.orders_lost}
                icon={XCircle}
                tone="rose"
              />
              <MiniStat
                label="Conversion Rate"
                value={`${metrics.conversion_rate}%`}
                icon={Percent}
                tone="violet"
              />
            </div>
          </Reveal>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <Reveal delayMs={90}>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-semibold">Lead Pipeline by Status</CardTitle>
                </CardHeader>
                <CardContent className="h-72 sm:h-80 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics.pipeline}
                      margin={{ top: 10, right: 12, left: -14, bottom: isMobileChart ? 12 : 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="status"
                        interval={0}
                        height={isMobileChart ? 68 : 48}
                        axisLine={false}
                        tickLine={false}
                        tick={
                          isMobileChart
                            ? { fontSize: 10, fill: '#475569', angle: -35, textAnchor: 'end' } as Record<string, unknown>
                            : renderPipelineDesktopTick
                        }
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                        }}
                      />
                      <Bar dataKey="count" fill="#8A122B" radius={[6, 6, 0, 0]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </Reveal>

            <Reveal delayMs={120}>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-semibold">Monthly Leads & Sales Value (₹)</CardTitle>
                </CardHeader>
                <CardContent className="h-72 sm:h-80 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={metrics.monthly}
                      margin={{ top: 10, right: 6, left: -14, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                        }}
                      />
                      <Bar yAxisId="left" dataKey="leads" name="Leads" fill="#8A122B" radius={[6, 6, 0, 0]} maxBarSize={32} />
                      <Bar yAxisId="right" dataKey="sales_value" name="Sales (₹)" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </Reveal>

            <Reveal delayMs={150}>
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base font-semibold">Lead Source Distribution</CardTitle>
                </CardHeader>
                <CardContent className="h-72 pt-2">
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
                          outerRadius={88}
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
            </Reveal>

            {isAdmin && (
              <Reveal delayMs={180}>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-semibold">Salesperson Performance</CardTitle>
                  </CardHeader>
                  <CardContent className="overflow-x-auto pt-2">
                    {teamPerformance.length === 0 ? (
                      <p className="text-sm text-slate-400 py-8 text-center">No team activity yet.</p>
                    ) : (
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-slate-100 text-slate-500">
                          <tr>
                            <th className="py-2.5 pr-3 font-medium">Executive</th>
                            <th className="py-2.5 px-2 font-medium">Assigned</th>
                            <th className="py-2.5 px-2 font-medium">Won</th>
                            <th className="py-2.5 px-2 font-medium">Conv %</th>
                            <th className="py-2.5 pl-2 text-right font-medium">Sales Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {teamPerformance.map((row) => (
                            <tr key={row.executive_id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="py-2.5 pr-3 font-medium text-slate-900">
                                {row.executive_name}
                              </td>
                              <td className="py-2.5 px-2 text-slate-700">{row.leads_assigned}</td>
                              <td className="py-2.5 px-2 text-emerald-700 font-semibold">
                                {row.won_leads}
                              </td>
                              <td className="py-2.5 px-2 text-slate-700">{row.conversion_rate}%</td>
                              <td className="py-2.5 pl-2 text-right font-semibold text-slate-900">
                                {formatINR(row.sales_value)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </CardContent>
                </Card>
              </Reveal>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const KPI_TONES = {
  rose: {
    card: 'bg-gradient-to-br from-rose-50/90 via-rose-50/40 to-white border-rose-100/80',
    icon: 'bg-rose-100/80 text-[#8A122B]',
  },
  emerald: {
    card: 'bg-gradient-to-br from-emerald-50/90 via-emerald-50/40 to-white border-emerald-100/80',
    icon: 'bg-emerald-100/80 text-emerald-700',
  },
  sky: {
    card: 'bg-gradient-to-br from-sky-50/90 via-sky-50/40 to-white border-sky-100/80',
    icon: 'bg-sky-100/80 text-sky-700',
  },
  amber: {
    card: 'bg-gradient-to-br from-amber-50/90 via-amber-50/40 to-white border-amber-200/80',
    icon: 'bg-amber-100/80 text-amber-700',
  },
  green: {
    card: 'bg-gradient-to-br from-emerald-50/90 via-teal-50/30 to-white border-emerald-100/80',
    icon: 'bg-emerald-100/80 text-emerald-700',
  },
} as const;

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string | number;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof KPI_TONES;
}) {
  const styles = KPI_TONES[tone];
  return (
    <Card className={`${styles.card} transition-transform duration-200 hover:-translate-y-0.5`}>
      <CardContent className="p-3.5 sm:p-4 flex items-center gap-3.5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${styles.icon}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-600 truncate">{title}</p>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <p className="text-xl sm:text-2xl font-bold text-slate-900">{value}</p>
            <p className="text-[11px] text-slate-500 sm:hidden truncate">{sub}</p>
          </div>
          <p className="hidden sm:block text-xs text-slate-500 mt-0.5 truncate">{sub}</p>
        </div>
      </CardContent>
    </Card>
  );
}

const MINI_TONES = {
  danger: 'bg-rose-100 text-rose-700',
  purple: 'bg-purple-50 text-purple-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  green: 'bg-green-50 text-green-700',
  rose: 'bg-rose-50 text-rose-700',
  violet: 'bg-violet-50 text-violet-700',
} as const;

function MiniStat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof MINI_TONES;
}) {
  const isDanger = tone === 'danger';
  return (
    <div
      className={`rounded-2xl border px-3.5 py-3 flex items-center justify-between sm:justify-start gap-2.5 transition-colors ${
        isDanger ? 'border-rose-200 bg-rose-50/60' : 'border-slate-200/75 bg-white'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${MINI_TONES[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-[11px] font-medium text-slate-500 truncate">{label}</p>
          <p className={`hidden sm:block text-lg font-bold leading-tight ${isDanger ? 'text-rose-700' : 'text-slate-900'}`}>
            {value}
          </p>
        </div>
      </div>
      <p className={`sm:hidden text-base font-bold ${isDanger ? 'text-rose-700' : 'text-slate-900'}`}>
        {value}
      </p>
    </div>
  );
}

function renderPipelineDesktopTick(props: {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string };
}) {
  const x = Number(props.x ?? 0);
  const y = Number(props.y ?? 0);
  const raw = String(props.payload?.value ?? '');
  const words = raw.split(' ');
  const lines =
    words.length > 1 ? [words[0], words.slice(1).join(' ')] : [raw];

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={12}
        textAnchor="middle"
        fill="#475569"
        fontSize={10.5}
        fontWeight={500}
      >
        {lines.map((line, i) => (
          <tspan key={i} x={0} dy={i === 0 ? 0 : 12}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
