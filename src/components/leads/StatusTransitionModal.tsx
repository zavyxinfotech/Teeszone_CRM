import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Loader2 } from 'lucide-react';
import { leadsService } from '@/services/leads.service';
import { statusTransitionSchema, type StatusTransitionValues } from '@/schemas/lead.schema';
import { isClosedStatus } from '@/lib/validation';
import { fromISTInputToUTC, toLocalDateTimeInputValue } from '@/lib/utils';
import {
  ALL_STATUSES,
  LOST_REASONS,
  NOT_INTERESTED_REASONS,
  type LeadWithOwner,
} from '@/types/crm.types';
import type { LeadStatus } from '@/types/database.types';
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

interface StatusTransitionModalProps {
  lead: LeadWithOwner;
  open: boolean;
  initialStatus?: LeadStatus;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function StatusTransitionModal({
  lead,
  open,
  initialStatus,
  onOpenChange,
  onSuccess,
}: StatusTransitionModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const wasClosed = isClosedStatus(lead.status);

  const form = useForm<StatusTransitionValues>({
    resolver: zodResolver(statusTransitionSchema),
    defaultValues: {
      new_status: initialStatus || lead.status,
      remarks: '',
      next_follow_up_at: lead.next_follow_up_at
        ? toLocalDateTimeInputValue(lead.next_follow_up_at)
        : toLocalDateTimeInputValue(new Date(Date.now() + 86400000).toISOString()),
      final_order_value: lead.expected_order_value ? String(lead.expected_order_value) : '',
      conversion_date: toLocalDateTimeInputValue(new Date().toISOString()),
      lost_reason: LOST_REASONS[0],
      not_interested_reason: NOT_INTERESTED_REASONS[0],
      quotation_reference: lead.quotation_reference || '',
    },
  });

  const targetStatus = form.watch('new_status') as LeadStatus;
  const errors = form.formState.errors;

  const onSubmit = async (values: StatusTransitionValues) => {
    setServerError(null);
    const willBeClosed = isClosedStatus(values.new_status);

    if (wasClosed && !willBeClosed && !values.next_follow_up_at) {
      form.setError('next_follow_up_at', {
        message: 'Reopening a closed lead requires a next follow-up date',
      });
      return;
    }

    try {
      await leadsService.transitionStatus({
        leadId: lead.id,
        newStatus: values.new_status as LeadStatus,
        remarks: values.remarks || null,
        nextFollowUpAt:
          !willBeClosed && values.next_follow_up_at
            ? fromISTInputToUTC(values.next_follow_up_at)
            : null,
        finalOrderValue:
          values.new_status === 'Won' && values.final_order_value
            ? Number(values.final_order_value)
            : null,
        conversionDate:
          (values.new_status === 'Won' || values.new_status === 'Lost') && values.conversion_date
            ? fromISTInputToUTC(values.conversion_date)
            : null,
        lostReason: values.new_status === 'Lost' ? values.lost_reason : null,
        notInterestedReason:
          values.new_status === 'Not Interested' ? values.not_interested_reason : null,
        quotationReference: values.quotation_reference || null,
      });
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update Lead Status</DialogTitle>
          <DialogDescription>
            {lead.company_name} ({lead.contact_person})
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {serverError && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="st-new-status">New Status</Label>
            <NativeSelect id="st-new-status" {...form.register('new_status')}>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </NativeSelect>
          </div>

          {targetStatus === 'Quotation Sent' && (
            <div className="space-y-1.5">
              <Label htmlFor="st-qt-ref">Quotation Reference</Label>
              <Input
                id="st-qt-ref"
                placeholder="e.g. TZ-QT-2026-045"
                {...form.register('quotation_reference')}
              />
            </div>
          )}

          {targetStatus === 'Won' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="st-order-val">
                  Final Order Value (₹ INR) <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="st-order-val"
                  type="number"
                  step="0.01"
                  min="1"
                  placeholder="e.g. 125000"
                  {...form.register('final_order_value')}
                />
                {errors.final_order_value && (
                  <p className="text-xs text-rose-600">{errors.final_order_value.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-conv-date">Conversion Date (IST)</Label>
                <Input
                  id="st-conv-date"
                  type="datetime-local"
                  {...form.register('conversion_date')}
                />
              </div>
            </>
          )}

          {targetStatus === 'Lost' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="st-lost-reason">
                  Lost Reason <span className="text-rose-600">*</span>
                </Label>
                <NativeSelect id="st-lost-reason" {...form.register('lost_reason')}>
                  {LOST_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </NativeSelect>
                {errors.lost_reason && (
                  <p className="text-xs text-rose-600">{errors.lost_reason.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-lost-date">Closure Date (IST)</Label>
                <Input
                  id="st-lost-date"
                  type="datetime-local"
                  {...form.register('conversion_date')}
                />
              </div>
            </>
          )}

          {targetStatus === 'Not Interested' && (
            <div className="space-y-1.5">
              <Label htmlFor="st-ni-reason">
                Reason <span className="text-rose-600">*</span>
              </Label>
              <NativeSelect id="st-ni-reason" {...form.register('not_interested_reason')}>
                {NOT_INTERESTED_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </NativeSelect>
              {errors.not_interested_reason && (
                <p className="text-xs text-rose-600">{errors.not_interested_reason.message}</p>
              )}
            </div>
          )}

          {!isClosedStatus(targetStatus) && (
            <div className="space-y-1.5">
              <Label htmlFor="st-next-fu">
                Next Follow-up Date (IST) {wasClosed && <span className="text-rose-600">*</span>}
              </Label>
              <Input
                id="st-next-fu"
                type="datetime-local"
                {...form.register('next_follow_up_at')}
              />
              {errors.next_follow_up_at && (
                <p className="text-xs text-rose-600">{errors.next_follow_up_at.message}</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="st-remarks">Remarks / Notes</Label>
            <Textarea
              id="st-remarks"
              placeholder="Add context about this status update..."
              {...form.register('remarks')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Update Status
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
