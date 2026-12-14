import { z } from 'zod';
import { CONTROL_CHAR_MULTILINE_REGEX, isClosedStatus } from '@/lib/validation';
import { ALL_STATUSES } from '@/types/crm.types';

export const completeFollowupSchema = z
  .object({
    activity_type: z.enum(['Follow-up', 'Call', 'WhatsApp', 'Email', 'Meeting', 'Quotation']),
    notes: z
      .string()
      .trim()
      .min(2, 'Interaction notes are required (min 2 characters)')
      .max(5000, 'Notes must be at most 5,000 characters')
      .refine((v) => !CONTROL_CHAR_MULTILINE_REGEX.test(v), 'Notes contain invalid control characters'),
    outcome: z.string().trim().max(200, 'Max 200 characters').optional().default(''),
    new_status: z.enum(ALL_STATUSES as [string, ...string[]]).optional(),
    next_follow_up_at: z.string().optional().default(''),
  })
  .superRefine((data, ctx) => {
    const targetClosed = data.new_status ? isClosedStatus(data.new_status) : false;
    if (!targetClosed) {
      if (!data.next_follow_up_at) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['next_follow_up_at'],
          message: 'Next follow-up date is required while lead remains active',
        });
      } else {
        const dt = new Date(data.next_follow_up_at);
        if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() - 5 * 60 * 1000) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['next_follow_up_at'],
            message: 'Next follow-up date cannot be in the past',
          });
        }
      }
    }
  });

export type CompleteFollowupValues = z.infer<typeof completeFollowupSchema>;

export const activityNoteSchema = z.object({
  activity_type: z.enum(['Call', 'WhatsApp', 'Email', 'Meeting', 'Quotation', 'Note']),
  notes: z
    .string()
    .trim()
    .min(2, 'Notes are required')
    .max(5000, 'Max 5,000 characters')
    .refine((v) => !CONTROL_CHAR_MULTILINE_REGEX.test(v), 'Invalid control characters'),
  outcome: z.string().trim().max(200).optional().default(''),
});

export type ActivityNoteValues = z.infer<typeof activityNoteSchema>;
