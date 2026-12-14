import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2 } from 'lucide-react';
import { activitiesService } from '@/services/activities.service';
import { completeFollowupSchema, type CompleteFollowupValues } from '@/schemas/followup.schema';
import { isClosedStatus } from '@/lib/validation';
import { fromISTInputToUTC, toLocalDateTimeInputValue } from '@/lib/utils';
import { ALL_STATUSES, type LeadWithOwner } from '@/types/crm.types';
import type { ActivityType, LeadStatus } from '@/types/database.types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';

interface CompleteFollowupModalProps {
  lead: LeadWithOwner;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CompleteFollowupModal({
  lead,
  open,
  onOpenChange,
  onSuccess,
}: CompleteFollowupModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);

  const tomorrow = () => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    d.setHours(11, 0, 0, 0);
    return toLocalDateTimeInputValue(d.toISOString());
  };

  const form = useForm<CompleteFollowupValues>({
    resolver: zodResolver(completeFollowupSchema),
    defaultValues: {
      activity_type: 'Follow-up',
      notes: '',
      outcome: '',
      new_status: lead.status,
      next_follow_up_at: tomorrow(),
    },
  });

  const targetStatus = form.watch('new_status') || lead.status;
  const targetClosed = isClosedStatus(targetStatus);
  const errors = form.formState.errors;

  const onSubmit = async (values: CompleteFollowupValues) => {
    setServerError(null);
    try {
      await activitiesService.completeFollowupAndSchedule({
        leadId: lead.id,
        activityType: values.activity_type as ActivityType,
        notes: values.notes,
        outcome: values.outcome || null,
        nextFollowUpAt:
          !targetClosed && values.next_follow_up_at
            ? fromISTInputToUTC(values.next_follow_up_at)
            : null,
        newStatus: values.new_status ? (values.new_status as LeadStatus) : null,
      });
      form.reset();
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to complete follow-up');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Complete Follow-up & Schedule Next</DialogTitle>
          <DialogDescription>
            {lead.company_name} — {lead.contact_person}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fu-type">Interaction Type</Label>
              <NativeSelect id="fu-type" {...form.register('activity_type')}>
                <option value="Follow-up">Follow-up</option>
                <option value="Call">Call</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Email">Email</option>
                <option value="Meeting">Meeting</option>
                <option value="Quotation">Quotation</option>
              </NativeSelect>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fu-status">Lead Status</Label>
              <NativeSelect id="fu-status" {...form.register('new_status')}>
                {ALL_STATUSES.filter((s) => !isClosedStatus(s)).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </NativeSelect>
              <p className="text-[11px] text-slate-400">
                To mark Won/Lost, use Update Status on the lead.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fu-outcome">Outcome Summary</Label>
            <Input
              id="fu-outcome"
              placeholder="e.g. Requested sample & bulk quote for 500 polos"
              {...form.register('outcome')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fu-notes">
              Interaction Notes <span className="text-rose-600">*</span>
            </Label>
            <Textarea
              id="fu-notes"
              placeholder="Record what was discussed with the customer..."
              {...form.register('notes')}
            />
            {errors.notes && <p className="text-xs text-rose-600">{errors.notes.message}</p>}
          </div>

          {!targetClosed && (
            <div className="space-y-1.5">
              <Label htmlFor="fu-next">
                Next Follow-up Date & Time (IST) <span className="text-rose-600">*</span>
              </Label>
              <Input
                id="fu-next"
                type="datetime-local"
                {...form.register('next_follow_up_at')}
              />
              {errors.next_follow_up_at && (
                <p className="text-xs text-rose-600">{errors.next_follow_up_at.message}</p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Follow-up
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
