import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BackButton } from '@/components/layout/BackButton';
import { getFollowupUrgencyClasses, getStatusBadgeClasses } from '@/lib/utils';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('BackButton navigation', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
  });

  it('navigates to fallback route when no in-app history exists', () => {
    window.history.replaceState({ idx: 0 }, '');
    render(
      <MemoryRouter>
        <BackButton fallbackTo="/leads" label="Back to Leads" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back to Leads' }));
    expect(mockNavigate).toHaveBeenCalledWith('/leads', { replace: true });
  });

  it('navigates back (-1) when in-app history exists', () => {
    window.history.replaceState({ idx: 2 }, '');
    render(
      <MemoryRouter>
        <BackButton fallbackTo="/leads" label="Back to Leads" />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back to Leads' }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });
});

describe('Status & follow-up color system', () => {
  it('assigns distinct semantic color classes per status', () => {
    expect(getStatusBadgeClasses('New')).toContain('blue');
    expect(getStatusBadgeClasses('Contacted')).toContain('cyan');
    expect(getStatusBadgeClasses('Qualified')).toContain('indigo');
    expect(getStatusBadgeClasses('Quotation Sent')).toContain('purple');
    expect(getStatusBadgeClasses('Negotiation')).toContain('amber');
    expect(getStatusBadgeClasses('Won')).toContain('emerald');
    expect(getStatusBadgeClasses('Lost')).toContain('rose');
  });

  it('assigns urgency classes for overdue and upcoming follow-ups', () => {
    expect(getFollowupUrgencyClasses('overdue')).toContain('rose');
    expect(getFollowupUrgencyClasses('today')).toContain('amber');
    expect(getFollowupUrgencyClasses('upcoming')).toContain('teal');
  });
});
