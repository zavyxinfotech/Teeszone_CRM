import { z } from 'zod';
import {
  CONTROL_CHAR_MULTILINE_REGEX,
  CONTROL_CHAR_SINGLE_LINE_REGEX,
  isClosedStatus,
  normalizePhoneToE164,
} from '@/lib/validation';
import { ALL_STATUSES, LEAD_SOURCES } from '@/types/crm.types';

const trimmedNonControlText = (label: string, min: number, max: number) =>
  z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= min, `${label} must be at least ${min} characters`)
    .refine((v) => v.length <= max, `${label} must be at most ${max} characters`)
    .refine((v) => !CONTROL_CHAR_SINGLE_LINE_REGEX.test(v), `${label} contains invalid control characters`);

export const leadFormSchema = z
  .object({
    contact_person: trimmedNonControlText('Contact person', 2, 100),
    company_name: trimmedNonControlText('Company / Organization', 2, 150),
    mobile_raw: z
      .string()
      .trim()
      .min(1, 'Mobile number is required')
      .superRefine((val, ctx) => {
        const res = normalizePhoneToE164(val);
        if (!res.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: res.error || 'Invalid mobile number',
          });
        }
      }),
    whatsapp_raw: z
      .string()
      .trim()
      .optional()
      .default('')
      .superRefine((val, ctx) => {
        if (!val) return;
        const res = normalizePhoneToE164(val);
        if (!res.valid) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: res.error || 'Invalid WhatsApp number',
          });
        }
      }),
    email: z
      .string()
      .trim()
      .optional()
      .default('')
      .superRefine((val, ctx) => {
        if (!val) return;
        if (/\s/.test(val)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Email must not contain whitespace' });
          return;
        }
        if (val.length > 254) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Email must be at most 254 characters' });
          return;
        }
        const emailCheck = z.string().email().safeParse(val);
        if (!emailCheck.success) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid email address' });
        }
      })
      .transform((v) => (v ? v.toLowerCase() : '')),
    city: trimmedNonControlText('City / Location', 2, 100),
    source: z.enum(LEAD_SOURCES as [string, ...string[]], {
      errorMap: () => ({ message: 'Select a lead source' }),
    }),
    product_interest: z.array(z.string()).min(1, 'Select at least one product category'),
    custom_product_interest: z.string().optional().default(''),
    expected_quantity: z
      .union([z.string(), z.number()])
      .transform((v) => (typeof v === 'number' ? String(v) : v.trim()))
      .refine((v) => v.length > 0, 'Expected quantity is required')
      .refine(
        (v) => /^\d+$/.test(v),
        'Expected quantity must be a whole positive integer (no decimals or letters)'
      )
      .transform((v) => Number(v))
      .refine(
        (v) => Number.isInteger(v) && v >= 1 && v <= 1_000_000,
        'Quantity must be between 1 and 1,000,000'
      ),
    assigned_to: z.string().uuid('Select a valid salesperson'),
    status: z.enum(ALL_STATUSES as [string, ...string[]]).default('New'),
    next_follow_up_at: z.string().optional().default(''),
    remarks: z
      .string()
      .optional()
      .default('')
      .refine((v) => v.length <= 5000, 'Remarks must be at most 5,000 characters')
      .refine((v) => !CONTROL_CHAR_MULTILINE_REGEX.test(v), 'Remarks contain invalid control characters'),
    quotation_reference: z.string().trim().max(100, 'Max 100 characters').optional().default(''),
    expected_order_value: z
      .union([z.string(), z.number(), z.null(), z.undefined()])
      .optional()
      .transform((v) => {
        if (v === null || v === undefined) return '';
        return typeof v === 'number' ? String(v) : v.trim();
      })
      .superRefine((val, ctx) => {
        if (!val) return;
        if (!/^\d+(\.\d{1,2})?$/.test(val) || Number(val) < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Enter a valid INR amount (e.g. 45000)',
          });
        }
      }),
    duplicate_override_reason: z.string().trim().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.product_interest.includes('Other')) {
      const custom = (data.custom_product_interest || '').trim();
      if (custom.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['custom_product_interest'],
          message: 'Please specify the custom product interest',
        });
      }
    }

    if (!isClosedStatus(data.status)) {
      if (!data.next_follow_up_at) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['next_follow_up_at'],
          message: 'Next follow-up date is required for active leads',
        });
      } else {
        const dt = new Date(data.next_follow_up_at);
        if (Number.isNaN(dt.getTime())) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['next_follow_up_at'],
            message: 'Enter a valid follow-up date and time',
          });
        } else if (dt.getTime() < Date.now() - 5 * 60 * 1000) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['next_follow_up_at'],
            message: 'Next follow-up date cannot be in the past',
          });
        }
      }
    }
  });

export type LeadFormValues = z.input<typeof leadFormSchema>;
export type LeadFormParsed = z.output<typeof leadFormSchema>;

export const statusTransitionSchema = z
  .object({
    new_status: z.enum(ALL_STATUSES as [string, ...string[]]),
    remarks: z
      .string()
      .max(5000, 'Max 5,000 characters')
      .refine((v) => !CONTROL_CHAR_MULTILINE_REGEX.test(v), 'Invalid control characters')
      .optional()
      .default(''),
    next_follow_up_at: z.string().optional().default(''),
    final_order_value: z.string().trim().optional().default(''),
    conversion_date: z.string().optional().default(''),
    lost_reason: z.string().trim().optional().default(''),
    not_interested_reason: z.string().trim().optional().default(''),
    quotation_reference: z.string().trim().max(100).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.new_status === 'Won') {
      if (!data.final_order_value || !/^\d+(\.\d{1,2})?$/.test(data.final_order_value) || Number(data.final_order_value) <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['final_order_value'],
          message: 'Final order value greater than ₹0 is required when Won',
        });
      }
    }
    if (data.new_status === 'Lost' && data.lost_reason.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lost_reason'],
        message: 'Lost reason is required',
      });
    }
    if (data.new_status === 'Not Interested' && data.not_interested_reason.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['not_interested_reason'],
        message: 'Reason is required for Not Interested',
      });
    }
    if (!isClosedStatus(data.new_status) && data.next_follow_up_at) {
      const dt = new Date(data.next_follow_up_at);
      if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() - 5 * 60 * 1000) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['next_follow_up_at'],
          message: 'Follow-up date cannot be in the past',
        });
      }
    }
  });

export type StatusTransitionValues = z.infer<typeof statusTransitionSchema>;
