import { useNavigate } from 'react-router-dom';
import { BackButton } from '@/components/layout/BackButton';
import { LeadForm } from '@/components/leads/LeadForm';

export function LeadCreatePage() {
  const navigate = useNavigate();

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div>
        <BackButton fallbackTo="/leads" label="Back to Leads" />
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mt-1">Add New Lead</h1>
        <p className="text-sm text-slate-500">
          Capture B2B apparel inquiry details in under a minute.
        </p>
      </div>

      {/* Clean borderless on mobile, bordered card on md+ */}
      <div className="md:rounded-lg md:border md:bg-card md:shadow-sm md:p-6 space-y-4">
        <div className="border-b pb-3 md:border-none md:pb-0">
          <h2 className="text-base font-semibold text-slate-900">Lead Information</h2>
          <p className="text-sm text-slate-500">
            Fields marked with <span className="text-rose-600">*</span> are required.
          </p>
        </div>
        <LeadForm
          onSuccess={(leadId) => navigate(`/leads/${leadId}`)}
          onCancel={() => navigate('/leads')}
        />
      </div>
    </div>
  );
}
