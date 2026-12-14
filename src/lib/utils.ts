import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import type { LeadStatus } from '@/types/database.types';

export const APP_TIMEZONE = (import.meta.env.VITE_APP_TIMEZONE as string) || 'Asia/Kolkata';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDateIST(isoDate: string | null | undefined, pattern = 'dd MMM yyyy'): string {
  if (!isoDate) return '—';
  return formatInTimeZone(new Date(isoDate), APP_TIMEZONE, pattern);
}

export function formatDateTimeIST(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  return formatInTimeZone(new Date(isoDate), APP_TIMEZONE, 'dd MMM yyyy, hh:mm a');
}

export function toLocalDateTimeInputValue(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  return formatInTimeZone(new Date(isoDate), APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm");
}

export function fromISTInputToUTC(localDateTime: string): string {
  const utcDate = fromZonedTime(localDateTime, APP_TIMEZONE);
  return utcDate.toISOString();
}

export function getISTDateRange(preset: 'today' | 'week' | 'month' | 'prev_month'): {
  start: string;
  end: string;
} {
  const now = new Date();
  let start: Date;
  let end: Date;

  switch (preset) {
    case 'today':
      start = startOfDay(now);
      end = endOfDay(now);
      break;
    case 'week':
      start = startOfWeek(now, { weekStartsOn: 1 });
      end = endOfWeek(now, { weekStartsOn: 1 });
      break;
    case 'month':
      start = startOfMonth(now);
      end = endOfMonth(now);
      break;
    case 'prev_month': {
      const prev = subMonths(now, 1);
      start = startOfMonth(prev);
      end = endOfMonth(prev);
      break;
    }
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

export function getStatusBadgeClasses(status: LeadStatus): string {
  switch (status) {
    case 'New':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Contacted':
      return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    case 'Qualified':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'Quotation Sent':
      return 'bg-purple-50 text-purple-700 border-purple-200';
    case 'Negotiation':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Won':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Lost':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'Not Interested':
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function getFollowupUrgencyClasses(urgency: 'overdue' | 'today' | 'upcoming'): string {
  switch (urgency) {
    case 'overdue':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'today':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'upcoming':
      return 'bg-teal-50 text-teal-800 border-teal-200';
  }
}

export function buildWhatsAppLink(phoneE164: string): string {
  const digits = phoneE164.replace(/\D/g, '');
  return `https://wa.me/${digits}`;
}

export function buildTelLink(phoneE164: string): string {
  return `tel:${phoneE164}`;
}
