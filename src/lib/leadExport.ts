import * as XLSX from 'xlsx';
import { formatDateTimeIST } from '@/lib/utils';
import type { LeadWithOwner } from '@/types/crm.types';

export interface LeadExportRow {
  'Company Name': string;
  'Contact Person': string;
  Mobile: string;
  WhatsApp: string;
  Email: string;
  Location: string;
  'Product Interest': string;
  'Expected Quantity': number;
  Status: string;
  'Assigned Salesperson': string;
  Source: string;
  'Created Date': string;
  'Next Follow-up': string;
  'Final Order Value (INR)': number | string;
  Remarks: string;
}

export function deduplicateLeads(leads: LeadWithOwner[]): LeadWithOwner[] {
  const seen = new Map<string, LeadWithOwner>();
  for (const lead of leads) {
    if (lead?.id && !seen.has(lead.id)) {
      seen.set(lead.id, lead);
    }
  }
  return Array.from(seen.values());
}

export function mapLeadsToExportRows(leads: LeadWithOwner[]): LeadExportRow[] {
  return deduplicateLeads(leads).map((lead) => ({
    'Company Name': lead.company_name,
    'Contact Person': lead.contact_person,
    Mobile: lead.mobile_e164,
    WhatsApp: lead.whatsapp_e164 || lead.mobile_e164,
    Email: lead.email || '',
    Location: lead.city || '',
    'Product Interest': Array.isArray(lead.product_interest)
      ? lead.product_interest.join(', ')
      : '',
    'Expected Quantity': lead.expected_quantity ?? 0,
    Status: lead.status,
    'Assigned Salesperson': lead.owner?.full_name || '',
    Source: lead.source || '',
    'Created Date': formatDateTimeIST(lead.created_at),
    'Next Follow-up': lead.next_follow_up_at ? formatDateTimeIST(lead.next_follow_up_at) : '',
    'Final Order Value (INR)': lead.final_order_value ?? '',
    Remarks: lead.remarks || '',
  }));
}

export function buildExportFilename(statusLabel: string, format: 'xlsx' | 'csv'): string {
  const safeStatus = statusLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `teeszone-leads-${safeStatus || 'all'}-${dateStamp}.${format}`;
}

export function downloadLeadsFile(
  leads: LeadWithOwner[],
  options: { statusLabel: string; format: 'xlsx' | 'csv' }
): { exportedCount: number; filename: string } {
  const rows = mapLeadsToExportRows(leads);
  const filename = buildExportFilename(options.statusLabel, options.format);
  if (rows.length === 0) {
    return { exportedCount: 0, filename };
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads');

  if (options.format === 'csv') {
    XLSX.writeFile(workbook, filename, { bookType: 'csv' });
  } else {
    XLSX.writeFile(workbook, filename, { bookType: 'xlsx' });
  }

  return { exportedCount: rows.length, filename };
}
