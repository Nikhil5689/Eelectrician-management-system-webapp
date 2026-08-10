/*
# Create Super Admin User

1. Creates auth user admin@sairam.com with password admin@123
2. Creates profile linked to Sai Ram Sales & Service company
3. Assigns Super Admin role with all permissions
4. Email confirmation is set to true so login works immediately
*/

DO $$
DECLARE
  v_user_id uuid;
  v_company_id uuid;
  v_role_id uuid;
BEGIN
  -- Get company
  SELECT id INTO v_company_id FROM public.companies WHERE name = 'Sai Ram Sales & Service' LIMIT 1;
  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  -- Get Super Admin role
  SELECT id INTO v_role_id FROM public.roles WHERE company_id = v_company_id AND name = 'Super Admin' LIMIT 1;
  IF v_role_id IS NULL THEN
    RAISE EXCEPTION 'Super Admin role not found';
  END IF;

  -- Create auth user (bcrypt with cost 10, matching Supabase auth format)
  v_user_id := gen_random_uuid();
  
  INSERT INTO auth.users (
    id,
    instance_id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    is_sso_user,
    is_anonymous
  ) VALUES (
    v_user_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'admin@sairam.com',
    crypt('admin@123', gen_salt('bf', 10)),
    now(),
    now(),
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    false,
    false,
    false
  );

  -- Create profile
  INSERT INTO public.profiles (id, company_id, full_name, phone, is_active)
  VALUES (v_user_id, v_company_id, 'Super Admin', '+919999999999', true)
  ON CONFLICT (id) DO NOTHING;

  -- Assign Super Admin role
  INSERT INTO public.user_roles (user_id, role_id)
  VALUES (v_user_id, v_role_id)
  ON CONFLICT (user_id, role_id) DO NOTHING;

  RAISE NOTICE 'Super Admin created: admin@sairam.com / admin@123';
END $$;
