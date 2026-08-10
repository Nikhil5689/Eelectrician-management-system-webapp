/*
# Core Schema: Companies, Profiles, Roles, Permissions

1. New Tables
- `companies`: Multi-company SaaS root. Each company is a tenant.
- `profiles`: Links auth.users to a company with role and display info.
- `roles`: Role definitions per company (Super Admin, Admin, Manager, Technician, Accountant).
- `permissions`: Individual configurable permissions.
- `role_permissions`: Many-to-many join.
- `user_roles`: Assigns roles to users.
2. Security
- RLS enabled on all tables, company-scoped access.
- Helper functions user_company_id(), user_has_permission(), user_has_role().
- Super Admin role bypasses company checks.
3. Notes
- First company "Sai Ram Sales & Service" seeded.
- Default roles + permissions seeded.
*/

-- ============================================================
-- COMPANIES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  phone text,
  email text,
  gst_number text,
  logo_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PROFILES (auth.users -> company)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- ROLES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PERMISSIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  description text,
  module text NOT NULL DEFAULT 'general',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- ROLE_PERMISSIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- USER_ROLES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- HELPER FUNCTIONS (after tables exist)
-- ============================================================

CREATE OR REPLACE FUNCTION public.user_company_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.user_has_permission(p_permission text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role_id = ur.role_id
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE ur.user_id = auth.uid()
      AND p.code = p_permission
  );
$$;

CREATE OR REPLACE FUNCTION public.user_has_role(p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid()
      AND r.name = p_role
  );
$$;

-- ============================================================
-- POLICIES: COMPANIES
-- ============================================================

DROP POLICY IF EXISTS "select_companies" ON public.companies;
CREATE POLICY "select_companies" ON public.companies FOR SELECT
  TO authenticated USING (
    id = public.user_company_id() OR public.user_has_role('Super Admin')
  );

DROP POLICY IF EXISTS "update_companies" ON public.companies;
CREATE POLICY "update_companies" ON public.companies FOR UPDATE
  TO authenticated USING (
    id = public.user_company_id() AND public.user_has_permission('manage_settings')
  ) WITH CHECK (
    id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

-- ============================================================
-- POLICIES: PROFILES
-- ============================================================

DROP POLICY IF EXISTS "select_profiles" ON public.profiles;
CREATE POLICY "select_profiles" ON public.profiles FOR SELECT
  TO authenticated USING (
    id = auth.uid()
    OR company_id = public.user_company_id()
  );

DROP POLICY IF EXISTS "insert_profiles" ON public.profiles;
CREATE POLICY "insert_profiles" ON public.profiles FOR INSERT
  TO authenticated WITH CHECK (
    id = auth.uid()
    OR public.user_has_permission('manage_employees')
  );

DROP POLICY IF EXISTS "update_profiles" ON public.profiles;
CREATE POLICY "update_profiles" ON public.profiles FOR UPDATE
  TO authenticated USING (
    id = auth.uid()
    OR (company_id = public.user_company_id() AND public.user_has_permission('manage_employees'))
  ) WITH CHECK (
    id = auth.uid()
    OR (company_id = public.user_company_id() AND public.user_has_permission('manage_employees'))
  );

-- ============================================================
-- POLICIES: ROLES
-- ============================================================

DROP POLICY IF EXISTS "select_roles" ON public.roles;
CREATE POLICY "select_roles" ON public.roles FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id() OR public.user_has_role('Super Admin')
  );

DROP POLICY IF EXISTS "insert_roles" ON public.roles;
CREATE POLICY "insert_roles" ON public.roles FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "update_roles" ON public.roles;
CREATE POLICY "update_roles" ON public.roles FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  ) WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "delete_roles" ON public.roles;
CREATE POLICY "delete_roles" ON public.roles FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
    AND is_system = false
  );

-- ============================================================
-- POLICIES: PERMISSIONS
-- ============================================================

DROP POLICY IF EXISTS "select_permissions" ON public.permissions;
CREATE POLICY "select_permissions" ON public.permissions FOR SELECT
  TO authenticated USING (true);

-- ============================================================
-- POLICIES: ROLE_PERMISSIONS
-- ============================================================

DROP POLICY IF EXISTS "select_role_permissions" ON public.role_permissions;
CREATE POLICY "select_role_permissions" ON public.role_permissions FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
      AND (r.company_id = public.user_company_id() OR public.user_has_role('Super Admin'))
    )
  );

DROP POLICY IF EXISTS "insert_role_permissions" ON public.role_permissions;
CREATE POLICY "insert_role_permissions" ON public.role_permissions FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
      AND r.company_id = public.user_company_id()
      AND public.user_has_permission('manage_settings')
    )
  );

DROP POLICY IF EXISTS "delete_role_permissions" ON public.role_permissions;
CREATE POLICY "delete_role_permissions" ON public.role_permissions FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.roles r
      WHERE r.id = role_id
      AND r.company_id = public.user_company_id()
      AND public.user_has_permission('manage_settings')
    )
  );

-- ============================================================
-- POLICIES: USER_ROLES
-- ============================================================

DROP POLICY IF EXISTS "select_user_roles" ON public.user_roles;
CREATE POLICY "select_user_roles" ON public.user_roles FOR SELECT
  TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
      AND p.company_id = public.user_company_id()
    )
  );

DROP POLICY IF EXISTS "insert_user_roles" ON public.user_roles;
CREATE POLICY "insert_user_roles" ON public.user_roles FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
      AND p.company_id = public.user_company_id()
      AND public.user_has_permission('manage_employees')
    )
  );

DROP POLICY IF EXISTS "delete_user_roles" ON public.user_roles;
CREATE POLICY "delete_user_roles" ON public.user_roles FOR DELETE
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = user_id
      AND p.company_id = public.user_company_id()
      AND public.user_has_permission('manage_employees')
    )
  );

-- ============================================================
-- SEED: PERMISSIONS
-- ============================================================

INSERT INTO public.permissions (code, name, description, module) VALUES
  ('create_complaint', 'Create Complaint', 'Can create new complaints', 'complaints'),
  ('edit_complaint', 'Edit Complaint', 'Can edit complaint details', 'complaints'),
  ('delete_complaint', 'Delete Complaint', 'Can delete complaints', 'complaints'),
  ('assign_complaint', 'Assign Complaint', 'Can assign complaints to employees', 'complaints'),
  ('view_complaints', 'View Complaints', 'Can view complaints', 'complaints'),
  ('view_reports', 'View Reports', 'Can view reports', 'reports'),
  ('view_finance', 'View Finance', 'Can view financial data', 'finance'),
  ('add_expense', 'Add Expense', 'Can add expenses', 'finance'),
  ('manage_employees', 'Manage Employees', 'Can manage employee records', 'employees'),
  ('manage_settings', 'Manage Settings', 'Can manage company settings', 'settings'),
  ('export_data', 'Export Data', 'Can export data', 'general'),
  ('manage_customers', 'Manage Customers', 'Can manage customer records', 'customers'),
  ('view_dashboard', 'View Dashboard', 'Can view dashboard', 'dashboard'),
  ('manage_inventory', 'Manage Inventory', 'Can manage inventory items', 'inventory'),
  ('approve_expenses', 'Approve Expenses', 'Can approve expense requests', 'finance'),
  ('view_audit_logs', 'View Audit Logs', 'Can view audit logs', 'audit'),
  ('manage_users', 'Manage Users', 'Can create and manage user accounts', 'users'),
  ('view_calendar', 'View Calendar', 'Can view scheduler calendar', 'calendar'),
  ('view_analytics', 'View Analytics', 'Can view analytics dashboard', 'analytics'),
  ('manage_notifications', 'Manage Notifications', 'Can send/manage notifications', 'notifications')
ON CONFLICT (code) DO NOTHING;

-- ============================================================
-- SEED: COMPANY + ROLES
-- ============================================================

DO $$
DECLARE
  v_company_id uuid;
  v_role_id uuid;
  v_perm record;
BEGIN
  INSERT INTO public.companies (name, address, phone, email)
  VALUES ('Sai Ram Sales & Service', 'Main Branch', '+919999999999', 'admin@sairam.com')
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_company_id;

  IF v_company_id IS NULL THEN
    SELECT id INTO v_company_id FROM public.companies WHERE name = 'Sai Ram Sales & Service' LIMIT 1;
  END IF;

  -- Super Admin role
  INSERT INTO public.roles (company_id, name, description, is_system)
  VALUES (v_company_id, 'Super Admin', 'Full system access', true)
  ON CONFLICT (company_id, name) DO NOTHING
  RETURNING id INTO v_role_id;

  IF v_role_id IS NULL THEN
    SELECT id INTO v_role_id FROM public.roles WHERE company_id = v_company_id AND name = 'Super Admin';
  END IF;

  FOR v_perm IN SELECT id FROM public.permissions LOOP
    INSERT INTO public.role_permissions (role_id, permission_id)
    VALUES (v_role_id, v_perm.id)
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- Other system roles
  INSERT INTO public.roles (company_id, name, description, is_system)
  VALUES
    (v_company_id, 'Admin', 'Company administrator', true),
    (v_company_id, 'Manager', 'Manager level access', true),
    (v_company_id, 'Technician', 'Field technician', true),
    (v_company_id, 'Accountant', 'Finance and accounting', true)
  ON CONFLICT (company_id, name) DO NOTHING;

  -- Admin permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM public.roles r, public.permissions p
  WHERE r.company_id = v_company_id AND r.name = 'Admin'
  ON CONFLICT DO NOTHING;

  -- Manager permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM public.roles r, public.permissions p
  WHERE r.company_id = v_company_id AND r.name = 'Manager'
    AND p.code IN ('create_complaint','edit_complaint','assign_complaint','view_complaints','view_reports','view_finance','add_expense','manage_employees','view_dashboard','view_calendar','approve_expenses','export_data')
  ON CONFLICT DO NOTHING;

  -- Technician permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM public.roles r, public.permissions p
  WHERE r.company_id = v_company_id AND r.name = 'Technician'
    AND p.code IN ('view_complaints','view_dashboard','view_calendar')
  ON CONFLICT DO NOTHING;

  -- Accountant permissions
  INSERT INTO public.role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM public.roles r, public.permissions p
  WHERE r.company_id = v_company_id AND r.name = 'Accountant'
    AND p.code IN ('view_finance','add_expense','view_reports','view_dashboard','export_data','approve_expenses')
  ON CONFLICT DO NOTHING;
END $$;

-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS companies_updated_at ON public.companies;
CREATE TRIGGER companies_updated_at BEFORE UPDATE ON public.companies
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS profiles_updated_at ON public.profiles;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS roles_updated_at ON public.roles;
CREATE TRIGGER roles_updated_at BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
