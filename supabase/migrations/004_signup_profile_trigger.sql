-- 004_signup_profile_trigger.sql
-- Automatically provision a sales_executive profile when a user signs up via Supabase Auth
-- Never allows self-assignment of admin role.

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_email TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, NEW.phone, 'Sales User'), '@', 1)
  );
  IF char_length(v_full_name) < 2 THEN
    v_full_name := 'Sales Executive';
  END IF;

  v_email := COALESCE(
    NEW.email,
    replace(COALESCE(NEW.phone, NEW.id::text), '+', '') || '@phone.teeszone.internal'
  );

  INSERT INTO public.profiles (
    id,
    full_name,
    designation,
    contact_email,
    auth_email,
    phone_e164,
    role,
    is_active
  ) VALUES (
    NEW.id,
    left(v_full_name, 100),
    'Sales Executive',
    lower(v_email),
    lower(v_email),
    CASE WHEN NEW.phone IS NOT NULL AND NEW.phone <> '' THEN
      CASE WHEN left(NEW.phone, 1) = '+' THEN NEW.phone ELSE '+' || NEW.phone END
    ELSE NULL END,
    'sales_executive',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
