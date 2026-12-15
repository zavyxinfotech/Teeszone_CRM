import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { BackButton } from '@/components/layout/BackButton';
import { usersService } from '@/services/users.service';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function SettingsPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['crm-settings'],
    queryFn: () => usersService.getSettings(),
  });

  const [companyName, setCompanyName] = useState('');
  const [sourcesText, setSourcesText] = useState('');
  const [productsText, setProductsText] = useState('');
  const [lostReasonsText, setLostReasonsText] = useState('');
  const [duplicateOverride, setDuplicateOverride] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setCompanyName(settings.company_name);
      setSourcesText((settings.lead_sources || []).join('\n'));
      setProductsText((settings.product_categories || []).join('\n'));
      setLostReasonsText((settings.lost_reasons || []).join('\n'));
      setDuplicateOverride(settings.duplicate_override_enabled);
    }
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !profile) return;
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    try {
      const toList = (txt: string) =>
        txt
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);

      await usersService.updateSettings(
        settings.id,
        {
          company_name: companyName.trim(),
          lead_sources: toList(sourcesText),
          product_categories: toList(productsText),
          lost_reasons: toList(lostReasonsText),
          duplicate_override_enabled: duplicateOverride,
        },
        profile.id
      );
      queryClient.invalidateQueries({ queryKey: ['crm-settings'] });
      setSavedMsg('CRM settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  return (
    <div className="max-w-3xl space-y-5 tz-animate-enter">
      <div>
        <BackButton fallbackTo="/dashboard" label="Back" />
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">CRM Settings</h1>
        <p className="text-sm text-slate-500">
          Configure company defaults, lead sources, product categories, and duplicate rules.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workspace Configuration</CardTitle>
          <CardDescription>One item per line for list fields.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            {savedMsg && (
              <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="flex items-center gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="company-name">Company Name</Label>
              <Input
                id="company-name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-sources">Lead Sources</Label>
              <Textarea
                id="lead-sources"
                rows={4}
                value={sourcesText}
                onChange={(e) => setSourcesText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="product-cats">Product Categories</Label>
              <Textarea
                id="product-cats"
                rows={4}
                value={productsText}
                onChange={(e) => setProductsText(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lost-reasons">Lost Reasons</Label>
              <Textarea
                id="lost-reasons"
                rows={4}
                value={lostReasonsText}
                onChange={(e) => setLostReasonsText(e.target.value)}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={duplicateOverride}
                onChange={(e) => setDuplicateOverride(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Allow Admin Duplicate Mobile Override
            </label>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Settings
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
