-- 002_rls_and_triggers.sql
-- TeesZone CRM — Strict Row Level Security, Immutability & Audit Triggers

-- Helper functions (SECURITY DEFINER to avoid recursive RLS lookups)
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', false);
$$;

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_crm_settings_updated_at
  BEFORE UPDATE ON public.crm_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent non-admin profile escalation or tampering
CREATE OR REPLACE FUNCTION public.protect_profile_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role <> OLD.role OR NEW.is_active <> OLD.is_active OR NEW.auth_email <> OLD.auth_email THEN
      RAISE EXCEPTION 'Unauthorized: only administrators can change role, active status, or auth identity';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profile_updates
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_updates();

-- Lead business rules & audit trigger
CREATE OR REPLACE FUNCTION public.enforce_lead_write_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin BOOLEAN;
  v_assignee_active BOOLEAN;
BEGIN
  v_is_admin := public.is_admin();

  -- Verify assigned_to is an active user
  SELECT is_active INTO v_assignee_active
  FROM public.profiles
  WHERE id = NEW.assigned_to;

  IF v_assignee_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Assigned owner must be an active user';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Normalize email case
    IF NEW.email IS NOT NULL THEN
      NEW.email := lower(trim(NEW.email));
    END IF;
    NEW.contact_person := trim(NEW.contact_person);
    NEW.company_name := trim(NEW.company_name);
    NEW.city := trim(NEW.city);

    -- Only admin can use duplicate override
    IF NEW.duplicate_overridden_by IS NOT NULL AND NOT v_is_admin THEN
      RAISE EXCEPTION 'Only administrators can override duplicate mobile numbers';
    END IF;

    -- Sales executive cannot assign to someone else
    IF auth.uid() IS NOT NULL AND NOT v_is_admin AND NEW.assigned_to <> auth.uid() THEN
      RAISE EXCEPTION 'Sales executives can only create leads assigned to themselves';
    END IF;

    -- Do not allow past follow-up date on newly created active lead (allow small 5 min clock skew)
    IF NEW.status NOT IN ('Won', 'Lost', 'Not Interested')
       AND NEW.next_follow_up_at < (now() - interval '5 minutes') THEN
      RAISE EXCEPTION 'Next follow-up date cannot be in the past for a new active lead';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.email IS NOT NULL THEN
      NEW.email := lower(trim(NEW.email));
    END IF;
    NEW.contact_person := trim(NEW.contact_person);
    NEW.company_name := trim(NEW.company_name);
    NEW.city := trim(NEW.city);

    -- Prevent non-admins from reassigning or archiving
    IF auth.uid() IS NOT NULL AND NOT v_is_admin THEN
      IF NEW.assigned_to <> OLD.assigned_to THEN
        RAISE EXCEPTION 'Only administrators can reassign leads';
      END IF;
      IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
        RAISE EXCEPTION 'Only administrators can archive or restore leads';
      END IF;
      IF NEW.duplicate_overridden_by IS DISTINCT FROM OLD.duplicate_overridden_by THEN
        RAISE EXCEPTION 'Only administrators can set duplicate overrides';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_lead_write_rules
  BEFORE INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.enforce_lead_write_rules();

-- Automatic Status History, Audit Log, and Notification trigger on leads
CREATE OR REPLACE FUNCTION public.log_lead_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID;
BEGIN
  v_actor := COALESCE(auth.uid(), NEW.created_by);

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.lead_status_history (lead_id, old_status, new_status, changed_by, change_reason)
    VALUES (NEW.id, NULL, NEW.status, v_actor, 'Lead created');

    INSERT INTO public.audit_logs (actor_id, entity_type, entity_id, action, new_values)
    VALUES (
      v_actor,
      'lead',
      NEW.id,
      'INSERT',
      jsonb_build_object(
        'company_name', NEW.company_name,
        'contact_person', NEW.contact_person,
        'mobile_e164', NEW.mobile_e164,
        'assigned_to', NEW.assigned_to,
        'status', NEW.status
      )
    );

    -- Notify assignee if assigned by someone else
    IF NEW.assigned_to <> v_actor THEN
      INSERT INTO public.notifications (recipient_id, notification_type, title, message, related_lead_id)
      VALUES (
        NEW.assigned_to,
        'lead_assigned',
        'New Lead Assigned',
        format('%s (%s) has been assigned to you.', NEW.company_name, NEW.contact_person),
        NEW.id
      );
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.lead_status_history (lead_id, old_status, new_status, changed_by, change_reason)
      VALUES (
        NEW.id,
        OLD.status,
        NEW.status,
        COALESCE(auth.uid(), NEW.assigned_to),
        COALESCE(NEW.lost_reason, NEW.not_interested_reason, 'Status updated')
      );
    END IF;

    IF NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
      INSERT INTO public.notifications (recipient_id, notification_type, title, message, related_lead_id)
      VALUES (
        NEW.assigned_to,
        'lead_reassigned',
        'Lead Reassigned to You',
        format('%s (%s) has been reassigned to you.', NEW.company_name, NEW.contact_person),
        NEW.id
      );
    END IF;

    INSERT INTO public.audit_logs (actor_id, entity_type, entity_id, action, old_values, new_values)
    VALUES (
      auth.uid(),
      'lead',
      NEW.id,
      CASE WHEN NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL THEN 'ARCHIVE' ELSE 'UPDATE' END,
      jsonb_build_object(
        'status', OLD.status,
        'assigned_to', OLD.assigned_to,
        'next_follow_up_at', OLD.next_follow_up_at,
        'final_order_value', OLD.final_order_value,
        'archived_at', OLD.archived_at
      ),
      jsonb_build_object(
        'status', NEW.status,
        'assigned_to', NEW.assigned_to,
        'next_follow_up_at', NEW.next_follow_up_at,
        'final_order_value', NEW.final_order_value,
        'archived_at', NEW.archived_at
      )
    );

    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_log_lead_changes
  AFTER INSERT OR UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.log_lead_changes();

-- Immutability guards for activities, lead_status_history, and audit_logs
CREATE OR REPLACE FUNCTION public.prevent_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Records in % are immutable and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_activities_immutable
  BEFORE UPDATE OR DELETE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

CREATE TRIGGER trg_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.lead_status_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_mutation();

-- =========================================================
-- ENABLE ROW LEVEL SECURITY ON EVERY APPLICATION TABLE
-- =========================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
CREATE POLICY "profiles_select_active_users"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY "profiles_update_admin_or_self_nonprivileged"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.is_active_user() AND (public.is_admin() OR id = auth.uid()))
  WITH CHECK (public.is_active_user() AND (public.is_admin() OR id = auth.uid()));

-- CRM SETTINGS policies
CREATE POLICY "crm_settings_select_active"
  ON public.crm_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY "crm_settings_update_admin"
  ON public.crm_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- LEADS policies
CREATE POLICY "leads_select_authorized"
  ON public.leads FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin() OR assigned_to = auth.uid())
  );

CREATE POLICY "leads_insert_authorized"
  ON public.leads FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND created_by = auth.uid()
    AND (public.is_admin() OR assigned_to = auth.uid())
  );

CREATE POLICY "leads_update_authorized"
  ON public.leads FOR UPDATE
  TO authenticated
  USING (
    public.is_active_user()
    AND (public.is_admin() OR assigned_to = auth.uid())
  )
  WITH CHECK (
    public.is_active_user()
    AND (public.is_admin() OR assigned_to = auth.uid())
  );

-- ACTIVITIES policies
CREATE POLICY "activities_select_authorized"
  ON public.activities FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id
        AND (public.is_admin() OR l.assigned_to = auth.uid())
    )
  );

CREATE POLICY "activities_insert_authorized"
  ON public.activities FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_active_user()
    AND performed_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id
        AND (public.is_admin() OR l.assigned_to = auth.uid())
    )
  );

-- LEAD STATUS HISTORY policies (read-only for clients; written by trigger)
CREATE POLICY "status_history_select_authorized"
  ON public.lead_status_history FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_id
        AND (public.is_admin() OR l.assigned_to = auth.uid())
    )
  );

-- NOTIFICATIONS policies
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (public.is_active_user() AND recipient_id = auth.uid());

CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (public.is_active_user() AND recipient_id = auth.uid())
  WITH CHECK (public.is_active_user() AND recipient_id = auth.uid());

-- AUDIT LOGS policies (admin sees all; sales exec sees audit logs for their assigned leads)
CREATE POLICY "audit_logs_select_authorized"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (
      public.is_admin()
      OR (
        entity_type = 'lead'
        AND EXISTS (
          SELECT 1 FROM public.leads l
          WHERE l.id = entity_id AND l.assigned_to = auth.uid()
        )
      )
    )
  );
