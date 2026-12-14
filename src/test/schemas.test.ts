import { describe, it, expect } from 'vitest';
import { leadFormSchema, statusTransitionSchema } from '@/schemas/lead.schema';
import { completeFollowupSchema } from '@/schemas/followup.schema';
import { passwordLoginSchema, passwordSignupSchema } from '@/schemas/auth.schema';

const VALID_UUID = '11111111-1111-1111-1111-111111111111';
const FUTURE_ISO = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16);

describe('Lead Form Zod Schema', () => {
  it('accepts a valid active lead', () => {
    const res = leadFormSchema.safeParse({
      contact_person: '  Ramesh Kumar  ',
      company_name: 'Apex Textiles Pvt Ltd',
      mobile_raw: '9876543210',
      whatsapp_raw: '',
      email: 'BUYER@APEX.COM',
      city: 'Tiruppur',
      source: 'Website',
      product_interest: ['Corporate Polo T-Shirts'],
      custom_product_interest: '',
      expected_quantity: '250',
      assigned_to: VALID_UUID,
      status: 'New',
      next_follow_up_at: FUTURE_ISO,
      remarks: '',
      quotation_reference: '',
      expected_order_value: '50000',
      duplicate_override_reason: '',
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.contact_person).toBe('Ramesh Kumar');
      expect(res.data.email).toBe('buyer@apex.com');
      expect(res.data.expected_quantity).toBe(250);
    }
  });

  it('accepts already-parsed numeric expected_quantity and empty expected_order_value', () => {
    const res = leadFormSchema.safeParse({
      contact_person: 'Ramesh Kumar',
      company_name: 'Apex Textiles Pvt Ltd',
      mobile_raw: '9876543210',
      city: 'Erode',
      source: 'Website',
      product_interest: ['Corporate Polo T-Shirts'],
      expected_quantity: 250 as unknown as string,
      expected_order_value: '',
      assigned_to: VALID_UUID,
      status: 'New',
      next_follow_up_at: FUTURE_ISO,
    });

    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.expected_quantity).toBe(250);
      expect(res.data.expected_order_value).toBe('');
    }
  });

  it('rejects whitespace-only contact person and decimal quantity', () => {
    const res = leadFormSchema.safeParse({
      contact_person: '   ',
      company_name: 'Apex Textiles',
      mobile_raw: '9876543210',
      city: 'Chennai',
      source: 'Website',
      product_interest: ['Corporate Uniforms'],
      expected_quantity: '12.5',
      assigned_to: VALID_UUID,
      status: 'New',
      next_follow_up_at: FUTURE_ISO,
    });
    expect(res.success).toBe(false);
  });

  it('requires custom_product_interest when Other is selected', () => {
    const res = leadFormSchema.safeParse({
      contact_person: 'Ramesh',
      company_name: 'Apex Textiles',
      mobile_raw: '9876543210',
      city: 'Chennai',
      source: 'Website',
      product_interest: ['Other'],
      custom_product_interest: '',
      expected_quantity: '100',
      assigned_to: VALID_UUID,
      status: 'New',
      next_follow_up_at: FUTURE_ISO,
    });
    expect(res.success).toBe(false);
  });
});

describe('Status Transition & Follow-up Schemas', () => {
  it('requires final_order_value > 0 when marking Won', () => {
    const res = statusTransitionSchema.safeParse({
      new_status: 'Won',
      final_order_value: '0',
    });
    expect(res.success).toBe(false);
  });

  it('requires lost_reason when marking Lost', () => {
    const res = statusTransitionSchema.safeParse({
      new_status: 'Lost',
      lost_reason: '',
    });
    expect(res.success).toBe(false);
  });

  it('requires next_follow_up_at when completing follow-up on active lead', () => {
    const res = completeFollowupSchema.safeParse({
      activity_type: 'Call',
      notes: 'Spoke with procurement manager',
      new_status: 'Qualified',
      next_follow_up_at: '',
    });
    expect(res.success).toBe(false);
  });
});

describe('Password-only Auth Schemas (Email or Phone + Password)', () => {
  it('accepts email + password login', () => {
    const res = passwordLoginSchema.safeParse({
      identifier: 'teeszoindia@gmail.com',
      password: 'strongpassword',
    });
    expect(res.success).toBe(true);
  });

  it('accepts Indian phone + password login', () => {
    const res = passwordLoginSchema.safeParse({
      identifier: '+91 75500 67707',
      password: 'strongpassword',
    });
    expect(res.success).toBe(true);
  });

  it('rejects mismatched signup passwords', () => {
    const res = passwordSignupSchema.safeParse({
      full_name: 'Archana',
      identifier: '9876543210',
      password: 'Password123',
      confirmPassword: 'Password456',
    });
    expect(res.success).toBe(false);
  });
});
