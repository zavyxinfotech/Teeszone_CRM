import { z } from 'zod';
import { normalizePhoneToE164 } from '@/lib/validation';

function validateEmailOrPhone(val: string, ctx: z.RefinementCtx) {
  const trimmed = val.trim();
  if (!trimmed) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Email or mobile number is required' });
    return;
  }
  if (trimmed.includes('@')) {
    if (trimmed.length > 254 || !z.string().email().safeParse(trimmed).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Enter a valid email address' });
    }
    return;
  }
  const phoneRes = normalizePhoneToE164(trimmed);
  if (!phoneRes.valid) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: phoneRes.error || 'Enter a valid email address or mobile number',
    });
  }
}

export const passwordLoginSchema = z.object({
  identifier: z.string().trim().superRefine(validateEmailOrPhone),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password is too long'),
});

export const passwordSignupSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters'),
    identifier: z.string().trim().superRefine(validateEmailOrPhone),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Enter a valid email address')
    .transform((v) => v.toLowerCase()),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type PasswordLoginInput = z.infer<typeof passwordLoginSchema>;
export type PasswordSignupInput = z.infer<typeof passwordSignupSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
