import { z } from 'zod';
import { normalizePhoneToE164 } from '@/lib/validation';

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(100),
  designation: z.string().trim().max(100).optional().default('Sales Executive'),
  contact_email: z
    .string()
    .trim()
    .email('Valid business contact email required')
    .max(254)
    .transform((v) => v.toLowerCase()),
  auth_email: z
    .string()
    .trim()
    .email('Unique login email identity required')
    .max(254)
    .transform((v) => v.toLowerCase()),
  phone_raw: z
    .string()
    .trim()
    .optional()
    .default('')
    .superRefine((val, ctx) => {
      if (!val) return;
      const res = normalizePhoneToE164(val);
      if (!res.valid) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: res.error || 'Invalid phone number' });
      }
    }),
  role: z.enum(['admin', 'sales_executive']).default('sales_executive'),
  password: z.string().min(8, 'Temporary password must be at least 8 characters').max(128),
});

export type CreateUserValues = z.infer<typeof createUserSchema>;
