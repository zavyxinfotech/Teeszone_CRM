-- 001_initial_schema.sql
-- TeesZone CRM — Sales Team Edition
-- Core schema, enums, tables, constraints, and indexes

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
CREATE TYPE public.user_role AS ENUM ('admin', 'sales_executive');

CREATE TYPE public.lead_source AS ENUM (
  'Website',
  'Facebook / Instagram Ads',
  'WhatsApp',
  'BNI Referral',
  'Customer Referral',
  'Cold Calling',
  'Exhibition / Events',
  'LinkedIn',
  'Existing Customer',
  'Other'
);

CREATE TYPE public.lead_status AS ENUM (
  'New',
  'Contacted',
  'Qualified',
  'Quotation Sent',
  'Negotiation',
  'Won',
  'Lost',
  'Not Interested'
);

CREATE TYPE public.activity_type AS ENUM (
  'Call',
  'WhatsApp',
  'Email',
  'Meeting',
  'Quotation',
  'Follow-up',
  'Note',
  'System'
);

-- Profiles table (1:1 with auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2 AND char_length(full_name) <= 100),
  designation TEXT,
  contact_email TEXT NOT NULL CHECK (char_length(contact_email) <= 254),
  auth_email TEXT NOT NULL UNIQUE CHECK (char_length(auth_email) <= 254),
  phone_e164 TEXT UNIQUE CHECK (phone_e164 IS NULL OR phone_e164 ~ '^\+[1-9]\d{6,14}$'),
  role public.user_role NOT NULL DEFAULT 'sales_executive',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- CRM Settings (single-row configuration managed by Admin)
CREATE TABLE public.crm_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL DEFAULT 'TeesZone Clothing Private Limited',
  lead_sources JSONB NOT NULL DEFAULT '["Website","Facebook / Instagram Ads","WhatsApp","BNI Referral","Customer Referral","Cold Calling","Exhibition / Events","LinkedIn","Existing Customer","Other"]'::jsonb,
  product_categories JSONB NOT NULL DEFAULT '["Corporate Polo T-Shirts","Corporate Uniforms","School Uniforms","Event T-Shirts","Sportswear","Blank Apparel","Other"]'::jsonb,
  lost_reasons JSONB NOT NULL DEFAULT '["Price too high","Competitor chosen","Requirement cancelled","Delayed timeline","Quality / specification mismatch","No response after follow-up","Other"]'::jsonb,
  not_interested_reasons JSONB NOT NULL DEFAULT '["No current requirement","Low budget","Already has fixed vendor","Out of service area","Invalid / wrong inquiry","Other"]'::jsonb,
  duplicate_override_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Leads table
CREATE TABLE public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_person TEXT NOT NULL CHECK (
    char_length(trim(contact_person)) >= 2
    AND char_length(contact_person) <= 100
    AND contact_person !~ '[\x00-\x1F\x7F]'
  ),
  company_name TEXT NOT NULL CHECK (
    char_length(trim(company_name)) >= 2
    AND char_length(company_name) <= 150
    AND company_name !~ '[\x00-\x1F\x7F]'
  ),
  mobile_e164 TEXT NOT NULL CHECK (mobile_e164 ~ '^\+[1-9]\d{6,14}$'),
  whatsapp_e164 TEXT CHECK (whatsapp_e164 IS NULL OR whatsapp_e164 ~ '^\+[1-9]\d{6,14}$'),
  email TEXT CHECK (
    email IS NULL
    OR (
      char_length(email) <= 254
      AND email !~ '\s'
      AND email ~* '^[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}$'
    )
  ),
  city TEXT NOT NULL CHECK (
    char_length(trim(city)) >= 2
    AND char_length(city) <= 100
  ),
  source public.lead_source NOT NULL,
  product_interest TEXT[] NOT NULL CHECK (array_length(product_interest, 1) >= 1),
  custom_product_interest TEXT,
  expected_quantity INTEGER NOT NULL CHECK (expected_quantity >= 1 AND expected_quantity <= 1000000),
  assigned_to UUID NOT NULL REFERENCES public.profiles(id),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  status public.lead_status NOT NULL DEFAULT 'New',
  next_follow_up_at TIMESTAMPTZ,
  expected_order_value NUMERIC(14, 2) CHECK (expected_order_value IS NULL OR expected_order_value >= 0),
  final_order_value NUMERIC(14, 2) CHECK (final_order_value IS NULL OR final_order_value > 0),
  quotation_reference TEXT CHECK (quotation_reference IS NULL OR char_length(quotation_reference) <= 100),
  remarks TEXT CHECK (
    remarks IS NULL
    OR (char_length(remarks) <= 5000 AND remarks !~ '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]')
  ),
  won_at TIMESTAMPTZ,
  lost_at TIMESTAMPTZ,
  lost_reason TEXT,
  not_interested_reason TEXT,
  duplicate_override_reason TEXT,
  duplicate_overridden_by UUID REFERENCES public.profiles(id),
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Business rule constraints
  CONSTRAINT chk_custom_product_required CHECK (
    NOT ('Other' = ANY(product_interest))
    OR (custom_product_interest IS NOT NULL AND char_length(trim(custom_product_interest)) >= 2)
  ),
  CONSTRAINT chk_active_lead_requires_followup CHECK (
    archived_at IS NOT NULL
    OR status IN ('Won', 'Lost', 'Not Interested')
    OR next_follow_up_at IS NOT NULL
  ),
  CONSTRAINT chk_closed_lead_no_pending_followup CHECK (
    status NOT IN ('Won', 'Lost', 'Not Interested')
    OR next_follow_up_at IS NULL
  ),
  CONSTRAINT chk_won_requires_value_and_date CHECK (
    status <> 'Won'
    OR (final_order_value IS NOT NULL AND final_order_value > 0 AND won_at IS NOT NULL)
  ),
  CONSTRAINT chk_lost_requires_reason_and_date CHECK (
    status <> 'Lost'
    OR (lost_reason IS NOT NULL AND char_length(trim(lost_reason)) >= 2 AND lost_at IS NOT NULL)
  ),
  CONSTRAINT chk_not_interested_requires_reason CHECK (
    status <> 'Not Interested'
    OR (not_interested_reason IS NOT NULL AND char_length(trim(not_interested_reason)) >= 2)
  )
);

-- Activities table (immutable interaction history)
CREATE TABLE public.activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE RESTRICT,
  activity_type public.activity_type NOT NULL,
  notes TEXT NOT NULL CHECK (
    char_length(trim(notes)) > 0
    AND char_length(notes) <= 5000
    AND notes !~ '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]'
  ),
  outcome TEXT,
  scheduled_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  performed_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Lead Status History (immutable)
CREATE TABLE public.lead_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE RESTRICT,
  old_status public.lead_status,
  new_status public.lead_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.profiles(id),
  change_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Audit Logs (immutable)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  old_values JSONB,
  new_values JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Required Indexes
CREATE INDEX idx_leads_mobile_e164 ON public.leads (mobile_e164);
CREATE INDEX idx_leads_assigned_to ON public.leads (assigned_to);
CREATE INDEX idx_leads_status ON public.leads (status);
CREATE INDEX idx_leads_next_follow_up_at ON public.leads (next_follow_up_at);
CREATE INDEX idx_leads_created_at ON public.leads (created_at DESC);
CREATE INDEX idx_leads_company_name ON public.leads (company_name);
CREATE INDEX idx_leads_archived_at ON public.leads (archived_at);

-- Prevent race conditions for duplicate active mobile numbers unless explicitly overridden by Admin
CREATE UNIQUE INDEX idx_leads_unique_active_mobile
  ON public.leads (mobile_e164)
  WHERE archived_at IS NULL
    AND status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation')
    AND duplicate_overridden_by IS NULL;

CREATE INDEX idx_activities_lead_id_created ON public.activities (lead_id, created_at DESC);
CREATE INDEX idx_status_history_lead_id_created ON public.lead_status_history (lead_id, created_at DESC);
CREATE INDEX idx_notifications_recipient_unread ON public.notifications (recipient_id, read_at, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id, created_at DESC);

-- Seed default settings row
INSERT INTO public.crm_settings (company_name) VALUES ('TeesZone Clothing Private Limited');
