import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LeadForm } from '@/components/leads/LeadForm';

export function LeadCreatePage() {
  const navigate = useNavigate();

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-900">Add New Lead</h1>
        <p className="text-sm text-slate-500">
          Capture B2B apparel inquiry details in under a minute.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lead Information</CardTitle>
          <CardDescription>
            Fields marked with <span className="text-rose-600">*</span> are required.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LeadForm
            onSuccess={(leadId) => navigate(`/leads/${leadId}`)}
            onCancel={() => navigate('/leads')}
          />
        </CardContent>
      </Card>
    </div>
  );
}
