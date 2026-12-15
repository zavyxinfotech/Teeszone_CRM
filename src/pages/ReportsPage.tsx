import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import { Download, Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BackButton } from '@/components/layout/BackButton';
import { reportsService } from '@/services/reports.service';
import { formatDateTimeIST, formatINR, getISTDateRange } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type ReportPreset = 'today' | 'week' | 'month' | 'prev_month' | 'custom';

export function ReportsPage() {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [preset, setPreset] = useState<ReportPreset>('month');
  const [customStart, setCustomStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [customEnd, setCustomEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const range =
    preset === 'custom'
      ? {
          start: new Date(`${customStart}T00:00:00+05:30`).toISOString(),
          end: new Date(`${customEnd}T23:59:59+05:30`).toISOString(),
        }
      : getISTDateRange(preset);

  const { data: metrics, isLoading: metricsLoading } = useQuery({
    queryKey: ['report-metrics', range.start, range.end, profile?.id],
    queryFn: () => reportsService.getDashboardMetrics(range.start, range.end),
    enabled: Boolean(profile?.id),
  });

  const { data: salespersonRows = [], isLoading: spLoading } = useQuery({
    queryKey: ['report-salesperson', range.start, range.end, profile?.id],
    queryFn: () => reportsService.getSalespersonReport(range.start, range.end),
    enabled: Boolean(profile?.id),
  });

  const handleExcelExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      // RLS automatically restricts getExportableLeads to authorized rows for the current user
      const leads = await reportsService.getExportableLeads(range.start, range.end);

      const leadSheetData = leads.map((l) => ({
        Company: l.company_name,
        Contact_Person: l.contact_person,
        Mobile: l.mobile_e164,
        WhatsApp: l.whatsapp_e164 || '',
        Email: l.email || '',
        City: l.city,
        Source: l.source,
        Product_Interest: l.product_interest.join(', '),
        Expected_Quantity: l.expected_quantity,
        Status: l.status,
        Owner: l.owner?.full_name || '',
        Expected_Value_INR: l.expected_order_value ?? '',
        Final_Order_Value_INR: l.final_order_value ?? '',
        Quotation_Ref: l.quotation_reference || '',
        Next_Followup_IST: l.next_follow_up_at ? formatDateTimeIST(l.next_follow_up_at) : '',
        Created_IST: formatDateTimeIST(l.created_at),
      }));

      const spSheetData = salespersonRows.map((r) => ({
        Executive_Name: r.executive_name,
        Leads_Assigned: r.leads_assigned,
        Leads_Created: r.leads_created,
        Followups_Completed: r.followups_completed,
        Quotations_Sent: r.quotations_sent,
        Won_Leads: r.won_leads,
        Lost_Leads: r.lost_leads,
        Conversion_Rate_Pct: r.conversion_rate,
        Sales_Value_INR: r.sales_value,
      }));

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(spSheetData), 'Salesperson_Summary');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(leadSheetData), 'Leads_Detail');

      const dateTag = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `TeesZone_CRM_Report_${dateTag}.xlsx`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5 tz-animate-enter">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <BackButton fallbackTo="/dashboard" label="Back" />
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">
            {isAdmin ? 'Sales & Pipeline Reports' : 'My Performance Reports'}
          </h1>
          <p className="text-sm text-slate-500">
            Database-verified metrics and authorized Excel exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200/80 bg-white p-1 flex-wrap shadow-xs">
            {(
              [
                ['today', 'Today'],
                ['week', 'This Week'],
                ['month', 'This Month'],
                ['prev_month', 'Prev Month'],
                ['custom', 'Custom'],
              ] as [ReportPreset, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-all ${
                  preset === key
                    ? 'bg-[#8A122B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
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

          <Button onClick={handleExcelExport} disabled={exporting}>
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export Excel
          </Button>
        </div>
      </div>

      {exportError && (
        <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Summary Grid */}
      {metricsLoading || !metrics ? (
        <Skeleton className="h-28 w-full" />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <SummaryBox label="Total Leads" value={metrics.total_leads} />
          <SummaryBox label="Active Pipeline" value={metrics.active_prospects} />
          <SummaryBox label="Quotations Sent" value={metrics.quotations_sent} />
          <SummaryBox label="Won / Lost" value={`${metrics.orders_won} / ${metrics.orders_lost}`} />
          <SummaryBox label="Total Sales Value" value={formatINR(metrics.total_sales_value)} />
        </div>
      )}

      {/* Salesperson Performance Table */}
      <Card>
        <CardHeader>
          <CardTitle>Salesperson Performance</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {spLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : salespersonRows.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No data in selected period.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Executive Name</th>
                  <th className="px-3 py-2.5">Assigned</th>
                  <th className="px-3 py-2.5">Created</th>
                  <th className="px-3 py-2.5">Follow-ups Done</th>
                  <th className="px-3 py-2.5">Quotations</th>
                  <th className="px-3 py-2.5">Won</th>
                  <th className="px-3 py-2.5">Lost</th>
                  <th className="px-3 py-2.5">Conv. Rate</th>
                  <th className="px-3 py-2.5 text-right">Sales Value</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {salespersonRows.map((row) => (
                  <tr key={row.executive_id} className="hover:bg-slate-50">
                    <td className="px-3 py-3 font-medium text-slate-900">{row.executive_name}</td>
                    <td className="px-3 py-3">{row.leads_assigned}</td>
                    <td className="px-3 py-3">{row.leads_created}</td>
                    <td className="px-3 py-3">{row.followups_completed}</td>
                    <td className="px-3 py-3">{row.quotations_sent}</td>
                    <td className="px-3 py-3 font-semibold text-emerald-700">{row.won_leads}</td>
                    <td className="px-3 py-3 text-rose-700">{row.lost_leads}</td>
                    <td className="px-3 py-3">{row.conversion_rate}%</td>
                    <td className="px-3 py-3 text-right font-semibold">
                      {formatINR(row.sales_value)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryBox({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border bg-white p-3.5">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
    </div>
  );
}
