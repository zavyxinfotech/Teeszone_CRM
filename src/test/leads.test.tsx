import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as XLSX from 'xlsx';
import {
  buildExportFilename,
  deduplicateLeads,
  downloadLeadsFile,
  mapLeadsToExportRows,
} from '@/lib/leadExport';
import type { LeadWithOwner } from '@/types/crm.types';
import { LeadsPage } from '@/pages/LeadsPage';

const mockUseAuth = vi.fn();
const mockListLeads = vi.fn();
const mockArchiveLead = vi.fn();

vi.mock('xlsx', async () => {
  const actual = await vi.importActual<typeof import('xlsx')>('xlsx');
  return {
    ...actual,
    writeFile: vi.fn(),
  };
});

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/services/users.service', () => ({
  usersService: {
    listActiveOwners: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/services/leads.service', () => ({
  leadsService: {
    listLeads: (...args: unknown[]) => mockListLeads(...args),
    archiveLead: (...args: unknown[]) => mockArchiveLead(...args),
    listLeadsForExport: vi.fn().mockResolvedValue([]),
  },
}));

function makeSampleLead(overrides: Partial<LeadWithOwner> = {}): LeadWithOwner {
  return {
    id: 'lead-1',
    company_name: 'Apex Textiles Pvt Ltd',
    contact_person: 'Ramesh Kumar',
    mobile_e164: '+919876543210',
    whatsapp_e164: '+919876543210',
    email: 'ramesh@apextextiles.in',
    city: 'Tiruppur',
    source: 'Website',
    product_interest: ['Corporate Polo T-Shirts'],
    custom_product_interest: null,
    expected_quantity: 500,
    expected_order_value: 150000,
    final_order_value: null,
    status: 'New',
    assigned_to: 'user-1',
    created_by: 'user-1',
    next_follow_up_at: '2026-12-20T05:30:00.000Z',
    remarks: 'Interested in 220 GSM cotton polo',
    won_at: null,
    lost_at: null,
    lost_reason: null,
    not_interested_reason: null,
    quotation_reference: null,
    duplicate_override_reason: null,
    duplicate_overridden_by: null,
    archived_at: null,
    created_at: '2026-12-15T05:00:00.000Z',
    updated_at: '2026-12-15T05:00:00.000Z',
    owner: {
      id: 'user-1',
      full_name: 'SAKTHIVEL M',
      contact_email: 'teeszoindia@gmail.com',
      phone_e164: '+917550067707',
    },
    ...overrides,
  };
}

describe('Lead export utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deduplicates leads by id', () => {
    const leadA = makeSampleLead({ id: 'a', company_name: 'Alpha' });
    const leadB = makeSampleLead({ id: 'b', company_name: 'Beta' });
    const result = deduplicateLeads([leadA, leadB, leadA]);
    expect(result).toHaveLength(2);
    expect(result.map((l) => l.id)).toEqual(['a', 'b']);
  });

  it('maps lead fields for export including owner and follow-up', () => {
    const rows = mapLeadsToExportRows([makeSampleLead()]);
    expect(rows).toHaveLength(1);
    expect(rows[0]['Company Name']).toBe('Apex Textiles Pvt Ltd');
    expect(rows[0]['Contact Person']).toBe('Ramesh Kumar');
    expect(rows[0].Status).toBe('New');
    expect(rows[0]['Assigned Salesperson']).toBe('SAKTHIVEL M');
    expect(rows[0].Location).toBe('Tiruppur');
    expect(rows[0]['Product Interest']).toBe('Corporate Polo T-Shirts');
  });

  it('builds status-specific filenames', () => {
    const name = buildExportFilename('Quotation Sent', 'xlsx');
    expect(name).toMatch(/^teeszone-leads-quotation-sent-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it('handles empty results gracefully without writing a file', () => {
    const res = downloadLeadsFile([], { statusLabel: 'Won', format: 'csv' });
    expect(res.exportedCount).toBe(0);
    expect(XLSX.writeFile).not.toHaveBeenCalled();
  });

  it('writes an xlsx file when leads are present', () => {
    const res = downloadLeadsFile([makeSampleLead()], { statusLabel: 'New', format: 'xlsx' });
    expect(res.exportedCount).toBe(1);
    expect(XLSX.writeFile).toHaveBeenCalledTimes(1);
  });
});

describe('LeadsPage actions and delete permissions', () => {
  function renderLeadsPage() {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <LeadsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockListLeads.mockResolvedValue({
      data: [makeSampleLead()],
      count: 1,
    });
    mockArchiveLead.mockResolvedValue(makeSampleLead({ archived_at: '2026-12-15T06:00:00Z' }));
  });

  it('shows View, Call, WhatsApp, and Delete actions for Admin and confirms archive', async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: 'admin-1', role: 'admin', full_name: 'SAKTHIVEL M' },
    });

    renderLeadsPage();

    const viewLinks = await screen.findAllByLabelText('View Apex Textiles Pvt Ltd');
    expect(viewLinks.length).toBeGreaterThan(0);

    const callLinks = screen.getAllByLabelText('Call Ramesh Kumar');
    expect(callLinks[0]).toHaveAttribute('href', 'tel:+919876543210');

    const waLinks = screen.getAllByLabelText('WhatsApp Ramesh Kumar');
    expect(waLinks[0]).toHaveAttribute('href', 'https://wa.me/919876543210');

    const deleteButtons = screen.getAllByLabelText('Delete Apex Textiles Pvt Ltd');
    expect(deleteButtons.length).toBeGreaterThan(0);

    fireEvent.click(deleteButtons[0]);

    expect(await screen.findByText('Archive Lead?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Archive Lead' }));

    await waitFor(() => {
      expect(mockArchiveLead).toHaveBeenCalledWith('lead-1');
    });
  });

  it('hides Delete action for Sales Executive', async () => {
    mockUseAuth.mockReturnValue({
      profile: { id: 'user-1', role: 'sales_executive', full_name: 'ARCHANA' },
    });

    renderLeadsPage();

    await screen.findAllByLabelText('View Apex Textiles Pvt Ltd');
    expect(screen.queryByLabelText('Delete Apex Textiles Pvt Ltd')).not.toBeInTheDocument();
  });
});
