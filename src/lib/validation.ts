import { parsePhoneNumberFromString } from 'libphonenumber-js';

// Control characters except tab/newline/carriage return for multi-line fields
// eslint-disable-next-line no-control-regex
export const CONTROL_CHAR_SINGLE_LINE_REGEX = /[\x00-\x1F\x7F]/;
// eslint-disable-next-line no-control-regex
export const CONTROL_CHAR_MULTILINE_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;

/**
 * Validates and normalizes a phone number to E.164 using libphonenumber-js.
 * Defaults to India (+91) when no country prefix is provided.
 */
export function normalizePhoneToE164(rawInput: string): {
  valid: boolean;
  e164: string | null;
  error?: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, e164: null, error: 'Phone number is required' };
  }

  // Reject alphabetic characters
  if (/[a-zA-Z]/.test(trimmed)) {
    return { valid: false, e164: null, error: 'Phone number cannot contain letters' };
  }

  const phoneNumber = parsePhoneNumberFromString(trimmed, 'IN');
  if (!phoneNumber || !phoneNumber.isValid()) {
    return {
      valid: false,
      e164: null,
      error: 'Enter a valid mobile number (e.g. 9876543210 or +91 98765 43210)',
    };
  }

  return {
    valid: true,
    e164: phoneNumber.number,
  };
}

export function isClosedStatus(status: string): boolean {
  return status === 'Won' || status === 'Lost' || status === 'Not Interested';
}
