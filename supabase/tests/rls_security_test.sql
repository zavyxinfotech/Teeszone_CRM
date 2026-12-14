-- supabase/tests/rls_security_test.sql
-- Automated PostgreSQL RLS & Business Rule Verification Script
-- Run inside a transaction that rolls back at the end so no test data persists.

BEGIN;

-- Create two test auth users in auth.users
INSERT INTO auth.users (id, email)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'test-admin@teeszone.internal'),
  ('22222222-2222-2222-2222-222222222222', 'test-exec-a@teeszone.internal'),
  ('33333333-3333-3333-3333-333333333333', 'test-exec-b@teeszone.internal');

INSERT INTO public.profiles (id, full_name, contact_email, auth_email, phone_e164, role, is_active)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Test Admin', 'admin@teeszone.in', 'test-admin@teeszone.internal', '+919000000001', 'admin', true),
  ('22222222-2222-2222-2222-222222222222', 'Exec A', 'office@teeszone.in', 'test-exec-a@teeszone.internal', '+919000000002', 'sales_executive', true),
  ('33333333-3333-3333-3333-333333333333', 'Exec B', 'office@teeszone.in', 'test-exec-b@teeszone.internal', '+919000000003', 'sales_executive', true);

-- 1. Switch to Exec A and insert a lead assigned to Exec A
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

INSERT INTO public.leads (
  id, contact_person, company_name, mobile_e164, city, source,
  product_interest, expected_quantity, assigned_to, created_by, status, next_follow_up_at
) VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ramesh Kumar', 'Apex Textiles', '+919876543210',
  'Tiruppur', 'Website', ARRAY['Corporate Polo T-Shirts'], 250,
  '22222222-2222-2222-2222-222222222222', '22222222-2222-2222-2222-222222222222',
  'New', now() + interval '1 day'
);

-- 2. Switch to Exec B: must see 0 rows for Exec A's lead
SET LOCAL request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.leads WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'RLS FAILURE: Exec B was able to read Exec A lead!';
  END IF;
END $$;

-- 3. Exec B must NOT be able to escalate their own role
DO $$
BEGIN
  UPDATE public.profiles SET role = 'admin' WHERE id = '33333333-3333-3333-3333-333333333333';
  RAISE EXCEPTION 'SECURITY FAILURE: Exec B escalated role to admin!';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Unauthorized%' THEN
      RAISE;
    END IF;
END $$;

-- 4. Admin must see Exec A's lead
SET LOCAL request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.leads WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'RLS FAILURE: Admin could not read lead!';
  END IF;
END $$;

ROLLBACK;
