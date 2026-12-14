-- 003_rpc_functions.sql
-- TeesZone CRM — Transactional RPCs, Duplicate Detection, Follow-up & Reporting Functions

-- 1. Duplicate Active Lead Detection (respects RLS / privacy)
CREATE OR REPLACE FUNCTION public.check_duplicate_active_lead(p_mobile_e164 TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead RECORD;
  v_is_admin BOOLEAN;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_is_admin := public.is_admin();

  SELECT
    l.id,
    l.company_name,
    l.contact_person,
    l.status,
    l.assigned_to,
    p.full_name AS owner_name,
    l.created_at
  INTO v_lead
  FROM public.leads l
  JOIN public.profiles p ON p.id = l.assigned_to
  WHERE l.mobile_e164 = p_mobile_e164
    AND l.archived_at IS NULL
    AND l.status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation')
  ORDER BY l.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('is_duplicate', false);
  END IF;

  IF v_is_admin OR v_lead.assigned_to = auth.uid() THEN
    RETURN jsonb_build_object(
      'is_duplicate', true,
      'can_view_details', true,
      'can_override', v_is_admin,
      'lead', jsonb_build_object(
        'id', v_lead.id,
        'company_name', v_lead.company_name,
        'contact_person', v_lead.contact_person,
        'status', v_lead.status,
        'owner_name', v_lead.owner_name,
        'created_at', v_lead.created_at
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'is_duplicate', true,
    'can_view_details', false,
    'can_override', false,
    'message', 'An active lead with this mobile number is already assigned to another sales executive.'
  );
END;
$$;

-- 2. Atomic Follow-up Completion & Next Scheduling
CREATE OR REPLACE FUNCTION public.complete_followup_and_schedule(
  p_lead_id UUID,
  p_activity_type public.activity_type,
  p_notes TEXT,
  p_outcome TEXT,
  p_next_follow_up_at TIMESTAMPTZ,
  p_new_status public.lead_status DEFAULT NULL
)
RETURNS public.leads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads;
  v_target_status public.lead_status;
  v_is_closed BOOLEAN;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found';
  END IF;

  IF NOT (public.is_admin() OR v_lead.assigned_to = auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden: you do not have access to this lead';
  END IF;

  IF v_lead.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot complete follow-up on an archived lead';
  END IF;

  v_target_status := COALESCE(p_new_status, v_lead.status);
  v_is_closed := v_target_status IN ('Won', 'Lost', 'Not Interested');

  IF NOT v_is_closed AND p_next_follow_up_at IS NULL THEN
    RAISE EXCEPTION 'Next follow-up date is required while lead remains active';
  END IF;

  IF NOT v_is_closed AND p_next_follow_up_at < (now() - interval '5 minutes') THEN
    RAISE EXCEPTION 'Next follow-up date cannot be in the past';
  END IF;

  INSERT INTO public.activities (
    lead_id,
    activity_type,
    notes,
    outcome,
    scheduled_at,
    completed_at,
    performed_by
  ) VALUES (
    p_lead_id,
    p_activity_type,
    trim(p_notes),
    NULLIF(trim(COALESCE(p_outcome, '')), ''),
    v_lead.next_follow_up_at,
    now(),
    auth.uid()
  );

  UPDATE public.leads
  SET
    next_follow_up_at = CASE WHEN v_is_closed THEN NULL ELSE p_next_follow_up_at END,
    status = v_target_status
  WHERE id = p_lead_id
  RETURNING * INTO v_lead;

  RETURN v_lead;
END;
$$;

-- 3. Atomic Lead Status Transition
CREATE OR REPLACE FUNCTION public.transition_lead_status(
  p_lead_id UUID,
  p_new_status public.lead_status,
  p_remarks TEXT DEFAULT NULL,
  p_next_follow_up_at TIMESTAMPTZ DEFAULT NULL,
  p_final_order_value NUMERIC DEFAULT NULL,
  p_conversion_date TIMESTAMPTZ DEFAULT NULL,
  p_lost_reason TEXT DEFAULT NULL,
  p_not_interested_reason TEXT DEFAULT NULL,
  p_quotation_reference TEXT DEFAULT NULL
)
RETURNS public.leads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads;
  v_was_closed BOOLEAN;
  v_will_be_closed BOOLEAN;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found';
  END IF;

  IF NOT (public.is_admin() OR v_lead.assigned_to = auth.uid()) THEN
    RAISE EXCEPTION 'Forbidden: you do not have access to this lead';
  END IF;

  IF v_lead.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot update an archived lead';
  END IF;

  v_was_closed := v_lead.status IN ('Won', 'Lost', 'Not Interested');
  v_will_be_closed := p_new_status IN ('Won', 'Lost', 'Not Interested');

  IF p_new_status = 'Won' THEN
    IF p_final_order_value IS NULL OR p_final_order_value <= 0 THEN
      RAISE EXCEPTION 'Final order value greater than 0 is required when marking a lead as Won';
    END IF;
  ELSIF p_new_status = 'Lost' THEN
    IF p_lost_reason IS NULL OR char_length(trim(p_lost_reason)) < 2 THEN
      RAISE EXCEPTION 'Lost reason is required when marking a lead as Lost';
    END IF;
  ELSIF p_new_status = 'Not Interested' THEN
    IF p_not_interested_reason IS NULL OR char_length(trim(p_not_interested_reason)) < 2 THEN
      RAISE EXCEPTION 'Reason is required when marking a lead as Not Interested';
    END IF;
  END IF;

  -- If reopening a closed lead, or transitioning to an active status without a future follow-up
  IF NOT v_will_be_closed THEN
    IF v_was_closed AND p_next_follow_up_at IS NULL THEN
      RAISE EXCEPTION 'Reopening a closed lead requires a next follow-up date';
    END IF;
    IF p_next_follow_up_at IS NOT NULL AND p_next_follow_up_at < (now() - interval '5 minutes') THEN
      RAISE EXCEPTION 'Next follow-up date cannot be in the past';
    END IF;
    IF p_next_follow_up_at IS NULL AND v_lead.next_follow_up_at IS NULL THEN
      RAISE EXCEPTION 'Every active lead must have a next follow-up date';
    END IF;
  END IF;

  UPDATE public.leads
  SET
    status = p_new_status,
    next_follow_up_at = CASE
      WHEN v_will_be_closed THEN NULL
      ELSE COALESCE(p_next_follow_up_at, v_lead.next_follow_up_at)
    END,
    final_order_value = CASE
      WHEN p_new_status = 'Won' THEN p_final_order_value
      WHEN NOT v_will_be_closed THEN NULL
      ELSE v_lead.final_order_value
    END,
    won_at = CASE
      WHEN p_new_status = 'Won' THEN COALESCE(p_conversion_date, now())
      WHEN NOT v_will_be_closed THEN NULL
      ELSE v_lead.won_at
    END,
    lost_at = CASE
      WHEN p_new_status = 'Lost' THEN COALESCE(p_conversion_date, now())
      WHEN NOT v_will_be_closed THEN NULL
      ELSE v_lead.lost_at
    END,
    lost_reason = CASE
      WHEN p_new_status = 'Lost' THEN trim(p_lost_reason)
      WHEN NOT v_will_be_closed THEN NULL
      ELSE v_lead.lost_reason
    END,
    not_interested_reason = CASE
      WHEN p_new_status = 'Not Interested' THEN trim(p_not_interested_reason)
      WHEN NOT v_will_be_closed THEN NULL
      ELSE v_lead.not_interested_reason
    END,
    quotation_reference = COALESCE(NULLIF(trim(COALESCE(p_quotation_reference, '')), ''), v_lead.quotation_reference)
  WHERE id = p_lead_id
  RETURNING * INTO v_lead;

  -- Record immutable activity note for the status transition
  INSERT INTO public.activities (
    lead_id,
    activity_type,
    notes,
    outcome,
    scheduled_at,
    completed_at,
    performed_by
  ) VALUES (
    p_lead_id,
    'System',
    COALESCE(
      NULLIF(trim(COALESCE(p_remarks, '')), ''),
      format('Status changed to %s', p_new_status::text)
    ),
    p_new_status::text,
    v_lead.next_follow_up_at,
    now(),
    auth.uid()
  );

  RETURN v_lead;
END;
$$;

-- 4. Admin-only Lead Reassignment
CREATE OR REPLACE FUNCTION public.reassign_lead(
  p_lead_id UUID,
  p_new_owner_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS public.leads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lead public.leads;
  v_old_owner_name TEXT;
  v_new_owner_name TEXT;
  v_new_owner_active BOOLEAN;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: only administrators can reassign leads';
  END IF;

  SELECT full_name, is_active INTO v_new_owner_name, v_new_owner_active
  FROM public.profiles WHERE id = p_new_owner_id;

  IF v_new_owner_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Target owner must be an active user';
  END IF;

  SELECT * INTO v_lead FROM public.leads WHERE id = p_lead_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Lead not found';
  END IF;

  SELECT full_name INTO v_old_owner_name FROM public.profiles WHERE id = v_lead.assigned_to;

  UPDATE public.leads
  SET assigned_to = p_new_owner_id
  WHERE id = p_lead_id
  RETURNING * INTO v_lead;

  INSERT INTO public.activities (
    lead_id, activity_type, notes, completed_at, performed_by
  ) VALUES (
    p_lead_id,
    'System',
    format(
      'Lead reassigned from %s to %s.%s',
      COALESCE(v_old_owner_name, 'previous owner'),
      v_new_owner_name,
      CASE WHEN p_reason IS NOT NULL AND trim(p_reason) <> '' THEN ' Reason: ' || trim(p_reason) ELSE '' END
    ),
    now(),
    auth.uid()
  );

  RETURN v_lead;
END;
$$;

-- 5. Admin-only Deactivate User and Reassign Active Leads
CREATE OR REPLACE FUNCTION public.deactivate_user_and_reassign(
  p_user_id UUID,
  p_reassign_to_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reassigned_count INTEGER;
  v_target_active BOOLEAN;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: only administrators can deactivate users';
  END IF;

  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Administrators cannot deactivate their own account';
  END IF;

  IF p_user_id = p_reassign_to_id THEN
    RAISE EXCEPTION 'Cannot reassign leads to the user being deactivated';
  END IF;

  SELECT is_active INTO v_target_active FROM public.profiles WHERE id = p_reassign_to_id;
  IF v_target_active IS NOT TRUE THEN
    RAISE EXCEPTION 'Reassignment target must be an active user';
  END IF;

  UPDATE public.leads
  SET assigned_to = p_reassign_to_id
  WHERE assigned_to = p_user_id
    AND archived_at IS NULL
    AND status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation');

  GET DIAGNOSTICS v_reassigned_count = ROW_COUNT;

  UPDATE public.profiles
  SET is_active = false
  WHERE id = p_user_id;

  INSERT INTO public.audit_logs (actor_id, entity_type, entity_id, action, new_values)
  VALUES (
    auth.uid(),
    'profile',
    p_user_id,
    'DEACTIVATE_AND_REASSIGN',
    jsonb_build_object('reassigned_active_leads', v_reassigned_count, 'reassigned_to', p_reassign_to_id)
  );

  RETURN jsonb_build_object(
    'deactivated_user_id', p_user_id,
    'reassigned_active_leads', v_reassigned_count
  );
END;
$$;

-- 6. Database-driven Dashboard KPIs & Charts
CREATE OR REPLACE FUNCTION public.get_dashboard_metrics(
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin BOOLEAN;
  v_uid UUID;
  v_today_start_ist TIMESTAMPTZ;
  v_today_end_ist TIMESTAMPTZ;
  v_total_leads BIGINT;
  v_new_leads_today BIGINT;
  v_active_prospects BIGINT;
  v_followups_due_today BIGINT;
  v_overdue_followups BIGINT;
  v_upcoming_followups BIGINT;
  v_followups_completed BIGINT;
  v_quotations_sent BIGINT;
  v_orders_won BIGINT;
  v_orders_lost BIGINT;
  v_total_sales_value NUMERIC;
  v_conversion_rate NUMERIC;
  v_pipeline JSONB;
  v_sources JSONB;
  v_monthly JSONB;
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_is_admin := public.is_admin();
  v_uid := auth.uid();

  -- Today boundaries in Asia/Kolkata
  v_today_start_ist := (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata');
  v_today_end_ist := v_today_start_ist + interval '1 day';

  SELECT
    COUNT(*) FILTER (WHERE created_at >= p_start_at AND created_at <= p_end_at),
    COUNT(*) FILTER (WHERE created_at >= v_today_start_ist AND created_at < v_today_end_ist),
    COUNT(*) FILTER (WHERE status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation')),
    COUNT(*) FILTER (WHERE status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation') AND next_follow_up_at >= v_today_start_ist AND next_follow_up_at < v_today_end_ist),
    COUNT(*) FILTER (WHERE status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation') AND next_follow_up_at < v_today_start_ist),
    COUNT(*) FILTER (WHERE status IN ('New', 'Contacted', 'Qualified', 'Quotation Sent', 'Negotiation') AND next_follow_up_at >= v_today_end_ist),
    COUNT(*) FILTER (WHERE status = 'Quotation Sent' AND created_at >= p_start_at AND created_at <= p_end_at),
    COUNT(*) FILTER (WHERE status = 'Won' AND won_at >= p_start_at AND won_at <= p_end_at),
    COUNT(*) FILTER (WHERE status = 'Lost' AND lost_at >= p_start_at AND lost_at <= p_end_at),
    COALESCE(SUM(final_order_value) FILTER (WHERE status = 'Won' AND won_at >= p_start_at AND won_at <= p_end_at), 0)
  INTO
    v_total_leads,
    v_new_leads_today,
    v_active_prospects,
    v_followups_due_today,
    v_overdue_followups,
    v_upcoming_followups,
    v_quotations_sent,
    v_orders_won,
    v_orders_lost,
    v_total_sales_value
  FROM public.leads
  WHERE archived_at IS NULL
    AND (v_is_admin OR assigned_to = v_uid);

  SELECT COUNT(*)
  INTO v_followups_completed
  FROM public.activities a
  JOIN public.leads l ON l.id = a.lead_id
  WHERE a.activity_type = 'Follow-up'
    AND a.completed_at >= p_start_at
    AND a.completed_at <= p_end_at
    AND l.archived_at IS NULL
    AND (v_is_admin OR l.assigned_to = v_uid);

  -- Conversion Rate = Won Leads / (Won Leads + Lost Leads) * 100
  IF (v_orders_won + v_orders_lost) > 0 THEN
    v_conversion_rate := round((v_orders_won::NUMERIC / (v_orders_won + v_orders_lost)::NUMERIC) * 100, 1);
  ELSE
    v_conversion_rate := 0;
  END IF;

  -- Pipeline distribution (active + closed in range or all non-archived)
  SELECT COALESCE(jsonb_agg(jsonb_build_object('status', s.status, 'count', COALESCE(c.cnt, 0)) ORDER BY s.ord), '[]'::jsonb)
  INTO v_pipeline
  FROM (VALUES
    ('New', 1), ('Contacted', 2), ('Qualified', 3), ('Quotation Sent', 4),
    ('Negotiation', 5), ('Won', 6), ('Lost', 7), ('Not Interested', 8)
  ) AS s(status, ord)
  LEFT JOIN (
    SELECT status::text AS status, COUNT(*) AS cnt
    FROM public.leads
    WHERE archived_at IS NULL AND (v_is_admin OR assigned_to = v_uid)
    GROUP BY status
  ) c ON c.status = s.status;

  -- Lead source distribution
  SELECT COALESCE(jsonb_agg(jsonb_build_object('source', source::text, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
  INTO v_sources
  FROM (
    SELECT source, COUNT(*) AS cnt
    FROM public.leads
    WHERE archived_at IS NULL
      AND created_at >= p_start_at AND created_at <= p_end_at
      AND (v_is_admin OR assigned_to = v_uid)
    GROUP BY source
  ) sub;

  -- Monthly leads & sales value (last 6 months in IST)
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'month', to_char(m, 'Mon YYYY'),
    'leads', COALESCE(ld.leads_cnt, 0),
    'sales_value', COALESCE(ld.sales_val, 0)
  ) ORDER BY m), '[]'::jsonb)
  INTO v_monthly
  FROM generate_series(
    date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata') - interval '5 months'),
    date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata')),
    interval '1 month'
  ) AS m
  LEFT JOIN (
    SELECT
      date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata') AS m_bucket,
      COUNT(*) AS leads_cnt,
      COALESCE(SUM(final_order_value) FILTER (WHERE status = 'Won'), 0) AS sales_val
    FROM public.leads
    WHERE archived_at IS NULL AND (v_is_admin OR assigned_to = v_uid)
    GROUP BY 1
  ) ld ON ld.m_bucket = m;

  RETURN jsonb_build_object(
    'total_leads', v_total_leads,
    'new_leads_today', v_new_leads_today,
    'active_prospects', v_active_prospects,
    'followups_due_today', v_followups_due_today,
    'overdue_followups', v_overdue_followups,
    'upcoming_followups', v_upcoming_followups,
    'followups_completed', v_followups_completed,
    'quotations_sent', v_quotations_sent,
    'orders_won', v_orders_won,
    'orders_lost', v_orders_lost,
    'conversion_rate', v_conversion_rate,
    'total_sales_value', v_total_sales_value,
    'pipeline', v_pipeline,
    'sources', v_sources,
    'monthly', v_monthly
  );
END;
$$;

-- 7. Salesperson Performance Report (respects role)
CREATE OR REPLACE FUNCTION public.get_salesperson_report(
  p_start_at TIMESTAMPTZ,
  p_end_at TIMESTAMPTZ
)
RETURNS TABLE (
  executive_id UUID,
  executive_name TEXT,
  leads_assigned BIGINT,
  leads_created BIGINT,
  followups_completed BIGINT,
  quotations_sent BIGINT,
  won_leads BIGINT,
  lost_leads BIGINT,
  conversion_rate NUMERIC,
  sales_value NUMERIC
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id AS executive_id,
    p.full_name AS executive_name,
    COUNT(l.id) FILTER (WHERE l.created_at >= p_start_at AND l.created_at <= p_end_at) AS leads_assigned,
    COUNT(l.id) FILTER (WHERE l.created_by = p.id AND l.created_at >= p_start_at AND l.created_at <= p_end_at) AS leads_created,
    (
      SELECT COUNT(*) FROM public.activities a
      WHERE a.performed_by = p.id
        AND a.activity_type = 'Follow-up'
        AND a.completed_at >= p_start_at
        AND a.completed_at <= p_end_at
    ) AS followups_completed,
    COUNT(l.id) FILTER (WHERE l.status = 'Quotation Sent' AND l.created_at >= p_start_at AND l.created_at <= p_end_at) AS quotations_sent,
    COUNT(l.id) FILTER (WHERE l.status = 'Won' AND l.won_at >= p_start_at AND l.won_at <= p_end_at) AS won_leads,
    COUNT(l.id) FILTER (WHERE l.status = 'Lost' AND l.lost_at >= p_start_at AND l.lost_at <= p_end_at) AS lost_leads,
    CASE
      WHEN (
        COUNT(l.id) FILTER (WHERE l.status = 'Won' AND l.won_at >= p_start_at AND l.won_at <= p_end_at)
        + COUNT(l.id) FILTER (WHERE l.status = 'Lost' AND l.lost_at >= p_start_at AND l.lost_at <= p_end_at)
      ) > 0 THEN
        round(
          (COUNT(l.id) FILTER (WHERE l.status = 'Won' AND l.won_at >= p_start_at AND l.won_at <= p_end_at)::NUMERIC /
          (
            COUNT(l.id) FILTER (WHERE l.status = 'Won' AND l.won_at >= p_start_at AND l.won_at <= p_end_at)
            + COUNT(l.id) FILTER (WHERE l.status = 'Lost' AND l.lost_at >= p_start_at AND l.lost_at <= p_end_at)
          )::NUMERIC) * 100,
          1
        )
      ELSE 0
    END AS conversion_rate,
    COALESCE(SUM(l.final_order_value) FILTER (WHERE l.status = 'Won' AND l.won_at >= p_start_at AND l.won_at <= p_end_at), 0) AS sales_value
  FROM public.profiles p
  LEFT JOIN public.leads l ON l.assigned_to = p.id AND l.archived_at IS NULL
  WHERE public.is_active_user()
    AND (public.is_admin() OR p.id = auth.uid())
  GROUP BY p.id, p.full_name
  ORDER BY sales_value DESC, leads_assigned DESC;
$$;
