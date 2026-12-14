import { describe, it, expect } from 'vitest';
import { normalizePhoneToE164, isClosedStatus } from '@/lib/validation';
import { buildWhatsAppLink, formatINR } from '@/lib/utils';

describe('Phone E.164 normalization & validation', () => {
  it('normalizes 10-digit Indian mobile numbers to +91 E.164', () => {
    const res = normalizePhoneToE164('9876543210');
    expect(res.valid).toBe(true);
    expect(res.e164).toBe('+919876543210');
  });

  it('normalizes formatted +91 numbers', () => {
    const res = normalizePhoneToE164('+91 75500 67707');
    expect(res.valid).toBe(true);
    expect(res.e164).toBe('+917550067707');
  });

  it('rejects alphabetic characters', () => {
    const res = normalizePhoneToE164('98765abc10');
    expect(res.valid).toBe(false);
    expect(res.e164).toBeNull();
  });

  it('rejects incomplete numbers', () => {
    const res = normalizePhoneToE164('98765');
    expect(res.valid).toBe(false);
  });
});

describe('Utility helpers', () => {
  it('identifies closed statuses accurately', () => {
    expect(isClosedStatus('Won')).toBe(true);
    expect(isClosedStatus('Lost')).toBe(true);
    expect(isClosedStatus('Not Interested')).toBe(true);
    expect(isClosedStatus('New')).toBe(false);
    expect(isClosedStatus('Negotiation')).toBe(false);
  });

  it('builds safe wa.me links without + prefix', () => {
    expect(buildWhatsAppLink('+917550067707')).toBe('https://wa.me/917550067707');
  });

  it('formats INR currency properly', () => {
    expect(formatINR(125000)).toContain('1,25,000');
  });
});
