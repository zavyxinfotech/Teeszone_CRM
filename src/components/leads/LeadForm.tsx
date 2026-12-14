import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ExternalLink, Loader2, AlertCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { leadsService } from '@/services/leads.service';
import { usersService } from '@/services/users.service';
import { leadFormSchema, type LeadFormParsed, type LeadFormValues } from '@/schemas/lead.schema';
import { normalizePhoneToE164, isClosedStatus } from '@/lib/validation';
import { fromISTInputToUTC, toLocalDateTimeInputValue, formatDateTimeIST } from '@/lib/utils';
import {
  ALL_STATUSES,
  LEAD_SOURCES,
  PRODUCT_CATEGORIES,
  type DuplicateCheckResult,
  type LeadWithOwner,
} from '@/types/crm.types';
import type { LeadSource, LeadStatus } from '@/types/database.types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';

interface LeadFormProps {
  existingLead?: LeadWithOwner;
  onSuccess: (leadId: string) => void;
  onCancel?: () => void;
}

export function LeadForm({ existingLead, onSuccess, onCancel }: LeadFormProps) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = profile?.role === 'admin';
  const isEdit = Boolean(existingLead);

  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<DuplicateCheckResult | null>(null);
  const [overrideDuplicate, setOverrideDuplicate] = useState(false);

  const {
    data: activeOwners = [],
    isLoading: ownersLoading,
    isError: ownersError,
    refetch: refetchOwners,
  } = useQuery({
    queryKey: ['active-owners'],
    queryFn: () => usersService.listActiveOwners(),
  });

  // Default next follow-up: tomorrow 10:00 AM IST
  const defaultNextFollowUp = () => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    d.setHours(10, 0, 0, 0);
    return toLocalDateTimeInputValue(d.toISOString());
  };

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: existingLead
      ? {
          contact_person: existingLead.contact_person,
          company_name: existingLead.company_name,
          mobile_raw: existingLead.mobile_e164,
          whatsapp_raw: existingLead.whatsapp_e164 || '',
          email: existingLead.email || '',
          city: existingLead.city,
          source: existingLead.source,
          product_interest: existingLead.product_interest,
          custom_product_interest: existingLead.custom_product_interest || '',
          expected_quantity: String(existingLead.expected_quantity),
          assigned_to: existingLead.assigned_to,
          status: existingLead.status,
          next_follow_up_at: existingLead.next_follow_up_at
            ? toLocalDateTimeInputValue(existingLead.next_follow_up_at)
            : '',
          remarks: existingLead.remarks || '',
          quotation_reference: existingLead.quotation_reference || '',
          expected_order_value: existingLead.expected_order_value
            ? String(existingLead.expected_order_value)
            : '',
          duplicate_override_reason: '',
        }
      : {
          contact_person: '',
          company_name: '',
          mobile_raw: '',
          whatsapp_raw: '',
          email: '',
          city: '',
          source: 'Website',
          product_interest: [],
          custom_product_interest: '',
          expected_quantity: '',
          assigned_to: profile?.id || '',
          status: 'New',
          next_follow_up_at: defaultNextFollowUp(),
          remarks: '',
          quotation_reference: '',
          expected_order_value: '',
          duplicate_override_reason: '',
        },
  });

  useEffect(() => {
    if (!isEdit && profile?.id && !form.getValues('assigned_to')) {
      form.setValue('assigned_to', profile.id);
    }
  }, [isEdit, profile?.id, form]);

  const selectedProducts = form.watch('product_interest') || [];
  const currentStatus = form.watch('status');
  const mobileRaw = form.watch('mobile_raw');

  const checkDuplicate = async (raw: string) => {
    if (isEdit) return;
    const res = normalizePhoneToE164(raw);
    if (!res.valid || !res.e164) {
      setDuplicateInfo(null);
      return;
    }
    try {
      const dup = await leadsService.checkDuplicateMobile(res.e164);
      setDuplicateInfo(dup.is_duplicate ? dup : null);
    } catch {
      // ignore background check error
    }
  };

  const toggleProduct = (category: string) => {
    const current = form.getValues('product_interest') || [];
    const next = current.includes(category)
      ? current.filter((c) => c !== category)
      : [...current, category];
    form.setValue('product_interest', next, { shouldValidate: true });
  };

  const onSubmit = async (rawValues: LeadFormValues) => {
    setServerError(null);
    const parsedResult = leadFormSchema.safeParse(rawValues);
    if (!parsedResult.success) {
      setServerError(parsedResult.error.issues[0]?.message || 'Please check the highlighted fields.');
      return;
    }
    const parsed: LeadFormParsed = parsedResult.data;

    const mobileNorm = normalizePhoneToE164(parsed.mobile_raw);
    if (!mobileNorm.valid || !mobileNorm.e164) {
      form.setError('mobile_raw', { message: mobileNorm.error || 'Invalid mobile number' });
      return;
    }

    let whatsappE164: string | null = null;
    if (parsed.whatsapp_raw) {
      const waNorm = normalizePhoneToE164(parsed.whatsapp_raw);
      if (!waNorm.valid || !waNorm.e164) {
        form.setError('whatsapp_raw', { message: waNorm.error || 'Invalid WhatsApp number' });
        return;
      }
      whatsappE164 = waNorm.e164;
    }

    try {
      if (!isEdit) {
        const dup = await leadsService.checkDuplicateMobile(mobileNorm.e164);
        if (dup.is_duplicate) {
          setDuplicateInfo(dup);
          if (!isAdmin || !overrideDuplicate) {
            setServerError(
              isAdmin
                ? 'Active duplicate lead detected. Review the existing lead or enable Admin Duplicate Override with a documented reason.'
                : dup.message || 'An active lead with this mobile number already exists.'
            );
            return;
          }
          if (!parsed.duplicate_override_reason || parsed.duplicate_override_reason.trim().length < 5) {
            form.setError('duplicate_override_reason', {
              message: 'Provide a documented reason (min 5 characters) for duplicate override',
            });
            return;
          }
        }
      }

      const nextFollowUpUtc =
        !isClosedStatus(parsed.status) && parsed.next_follow_up_at
          ? fromISTInputToUTC(parsed.next_follow_up_at)
          : null;

      if (isEdit && existingLead) {
        const updated = await leadsService.updateLead(existingLead.id, {
          contact_person: parsed.contact_person,
          company_name: parsed.company_name,
          mobile_e164: mobileNorm.e164,
          whatsapp_e164: whatsappE164,
          email: parsed.email || null,
          city: parsed.city,
          source: parsed.source as LeadSource,
          product_interest: parsed.product_interest,
          custom_product_interest: parsed.product_interest.includes('Other')
            ? parsed.custom_product_interest?.trim() || null
            : null,
          expected_quantity: parsed.expected_quantity,
          next_follow_up_at: nextFollowUpUtc,
          remarks: parsed.remarks || null,
          quotation_reference: parsed.quotation_reference || null,
          expected_order_value: parsed.expected_order_value
            ? Number(parsed.expected_order_value)
            : null,
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['leads'] }),
          queryClient.invalidateQueries({ queryKey: ['lead', updated.id] }),
          queryClient.invalidateQueries({ queryKey: ['followups'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        ]);
        onSuccess(updated.id);
      } else {
        const created = await leadsService.createLead({
          contact_person: parsed.contact_person,
          company_name: parsed.company_name,
          mobile_e164: mobileNorm.e164,
          whatsapp_e164: whatsappE164,
          email: parsed.email || null,
          city: parsed.city,
          source: parsed.source as LeadSource,
          product_interest: parsed.product_interest,
          custom_product_interest: parsed.product_interest.includes('Other')
            ? parsed.custom_product_interest?.trim() || null
            : null,
          expected_quantity: parsed.expected_quantity,
          assigned_to: isAdmin ? parsed.assigned_to : profile!.id,
          created_by: profile!.id,
          status: parsed.status as LeadStatus,
          next_follow_up_at: nextFollowUpUtc,
          remarks: parsed.remarks || null,
          quotation_reference: parsed.quotation_reference || null,
          expected_order_value: parsed.expected_order_value
            ? Number(parsed.expected_order_value)
            : null,
          duplicate_overridden_by:
            duplicateInfo?.is_duplicate && isAdmin && overrideDuplicate ? profile!.id : null,
          duplicate_override_reason:
            duplicateInfo?.is_duplicate && isAdmin && overrideDuplicate
              ? parsed.duplicate_override_reason?.trim() || null
              : null,
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['leads'] }),
          queryClient.invalidateQueries({ queryKey: ['followups'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        ]);
        onSuccess(created.id);
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to save lead. Please try again.');
    }
  };

  const errors = form.formState.errors;

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      {duplicateInfo?.is_duplicate && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 space-y-2.5">
          <div className="flex items-start gap-2 text-amber-900">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Duplicate Active Lead Detected</p>
              {duplicateInfo.can_view_details && duplicateInfo.lead ? (
                <p className="mt-1 text-amber-800">
                  Existing lead: <strong>{duplicateInfo.lead.company_name}</strong> (
                  {duplicateInfo.lead.contact_person}) • Status:{' '}
                  <strong>{duplicateInfo.lead.status}</strong> • Owner:{' '}
                  <strong>{duplicateInfo.lead.owner_name}</strong> • Created{' '}
                  {formatDateTimeIST(duplicateInfo.lead.created_at)}{' '}
                  <Link
                    to={`/leads/${duplicateInfo.lead.id}`}
                    className="inline-flex items-center gap-1 font-medium underline ml-1"
                  >
                    Open Lead <ExternalLink className="h-3 w-3" />
                  </Link>
                </p>
              ) : (
                <p className="mt-1 text-amber-800">{duplicateInfo.message}</p>
              )}
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 border-t border-amber-200 space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideDuplicate}
                  onChange={(e) => setOverrideDuplicate(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400"
                />
                Admin Duplicate Override — allow creating another active lead for this number
              </label>
              {overrideDuplicate && (
                <div>
                  <Input
                    placeholder="Documented reason for duplicate override (required)..."
                    {...form.register('duplicate_override_reason')}
                    className="bg-white"
                  />
                  {errors.duplicate_override_reason && (
                    <p className="mt-1 text-xs text-rose-600">
                      {errors.duplicate_override_reason.message}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Primary Contact & Company Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="contact_person">
            Contact Person <span className="text-rose-600">*</span>
          </Label>
          <Input
            id="contact_person"
            placeholder="e.g. Rajesh Sharma"
            {...form.register('contact_person')}
          />
          {errors.contact_person && (
            <p className="text-xs text-rose-600">{errors.contact_person.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="company_name">
            Company / Organization <span className="text-rose-600">*</span>
          </Label>
          <Input
            id="company_name"
            placeholder="e.g. Apex Tech Solutions Pvt Ltd"
            {...form.register('company_name')}
          />
          {errors.company_name && (
            <p className="text-xs text-rose-600">{errors.company_name.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="mobile_raw">
            Mobile Number (India +91 default) <span className="text-rose-600">*</span>
          </Label>
          <Input
            id="mobile_raw"
            type="tel"
            placeholder="9876543210 or +91 98765 43210"
            {...form.register('mobile_raw')}
            onBlur={() => checkDuplicate(mobileRaw || '')}
          />
          {errors.mobile_raw && (
            <p className="text-xs text-rose-600">{errors.mobile_raw.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="whatsapp_raw">WhatsApp Number (Optional)</Label>
          <Input
            id="whatsapp_raw"
            type="tel"
            placeholder="Same as mobile or alternate number"
            {...form.register('whatsapp_raw')}
          />
          {errors.whatsapp_raw && (
            <p className="text-xs text-rose-600">{errors.whatsapp_raw.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email (Optional)</Label>
          <Input
            id="email"
            type="email"
            placeholder="buyer@company.com"
            {...form.register('email')}
          />
          {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="city">
            City / Location <span className="text-rose-600">*</span>
          </Label>
          <Input id="city" placeholder="e.g. Chennai, Bengaluru" {...form.register('city')} />
          {errors.city && <p className="text-xs text-rose-600">{errors.city.message}</p>}
        </div>
      </div>

      {/* Product Interest Multi-Select */}
      <div className="space-y-2">
        <Label>
          Product Interest <span className="text-rose-600">*</span>
        </Label>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {PRODUCT_CATEGORIES.map((category) => {
            const checked = selectedProducts.includes(category);
            return (
              <label
                key={category}
                className={`flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-sm cursor-pointer transition-colors min-h-[44px] ${
                  checked
                    ? 'border-brand-navy bg-slate-900/5 font-medium text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleProduct(category)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-navy"
                />
                <span>{category}</span>
              </label>
            );
          })}
        </div>
        {errors.product_interest && (
          <p className="text-xs text-rose-600">{errors.product_interest.message}</p>
        )}

        {selectedProducts.includes('Other') && (
          <div className="pt-1 space-y-1.5">
            <Label htmlFor="custom_product_interest">
              Specify Other Product <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="custom_product_interest"
              placeholder="e.g. Custom Hoodies or Industrial Aprons"
              {...form.register('custom_product_interest')}
            />
            {errors.custom_product_interest && (
              <p className="text-xs text-rose-600">{errors.custom_product_interest.message}</p>
            )}
          </div>
        )}
      </div>

      {/* Deal & Assignment Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="source">
            Lead Source <span className="text-rose-600">*</span>
          </Label>
          <NativeSelect id="source" {...form.register('source')}>
            {LEAD_SOURCES.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </NativeSelect>
          {errors.source && <p className="text-xs text-rose-600">{errors.source.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="expected_quantity">
            Expected Quantity (Pieces) <span className="text-rose-600">*</span>
          </Label>
          <Input
            id="expected_quantity"
            type="number"
            min={1}
            max={1000000}
            step={1}
            placeholder="e.g. 250"
            {...form.register('expected_quantity')}
          />
          {errors.expected_quantity && (
            <p className="text-xs text-rose-600">{errors.expected_quantity.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="assigned_to">
            Lead Assigned To <span className="text-rose-600">*</span>
          </Label>
          <NativeSelect
            id="assigned_to"
            disabled={!isAdmin || isEdit || ownersLoading}
            {...form.register('assigned_to')}
          >
            {ownersLoading && <option value="">Loading team members...</option>}
            {!ownersLoading && activeOwners.length === 0 && (
              <option value="">No active team members found</option>
            )}
            {activeOwners.map((owner) => (
              <option key={owner.id} value={owner.id}>
                {owner.full_name} ({owner.role === 'admin' ? 'Admin' : 'Sales Executive'})
              </option>
            ))}
          </NativeSelect>
          {ownersError && (
            <p className="text-xs text-rose-600 flex items-center gap-2">
              Failed to load team members.
              <button type="button" onClick={() => refetchOwners()} className="underline">
                Retry
              </button>
            </p>
          )}
          {!isAdmin && (
            <p className="text-xs text-slate-500">
              Leads you create are automatically assigned to you.
            </p>
          )}
          {errors.assigned_to && (
            <p className="text-xs text-rose-600">{errors.assigned_to.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="status">Lead Status</Label>
          <NativeSelect id="status" disabled={isEdit} {...form.register('status')}>
            {ALL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </NativeSelect>
        </div>

        {!isClosedStatus(currentStatus || 'New') && (
          <div className="space-y-1.5">
            <Label htmlFor="next_follow_up_at">
              Next Follow-up Date & Time (IST) <span className="text-rose-600">*</span>
            </Label>
            <Input
              id="next_follow_up_at"
              type="datetime-local"
              {...form.register('next_follow_up_at')}
            />
            {errors.next_follow_up_at && (
              <p className="text-xs text-rose-600">{errors.next_follow_up_at.message}</p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="expected_order_value">Expected Order Value (₹ INR, Optional)</Label>
          <Input
            id="expected_order_value"
            type="number"
            min={0}
            step="0.01"
            placeholder="e.g. 75000"
            {...form.register('expected_order_value')}
          />
          {errors.expected_order_value && (
            <p className="text-xs text-rose-600">{errors.expected_order_value.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="quotation_reference">Quotation Reference (Optional)</Label>
          <Input
            id="quotation_reference"
            placeholder="e.g. TZ-QT-2026-041"
            {...form.register('quotation_reference')}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="remarks">Remarks / Requirements Notes (Optional)</Label>
        <Textarea
          id="remarks"
          placeholder="GSM preference, logo printing/embroidery details, delivery timeline..."
          {...form.register('remarks')}
        />
        {errors.remarks && <p className="text-xs text-rose-600">{errors.remarks.message}</p>}
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2 border-t">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {isEdit ? 'Save Changes' : 'Create Lead'}
        </Button>
      </div>
    </form>
  );
}
