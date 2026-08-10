-- ============================================================
-- SUPABASE COMPLETE RESET AND SEED SCRIPT
-- ============================================================
-- Description: Wipes all existing tables, recreates schema, functions, triggers,
-- RLS policies, and seeds initial system data with the requested users:
-- 1. admin@sairam.com / admin123 (Super Admin)
-- 2. nikesh@sairam.com / nikesh123 (Admin)
-- 3. roshan@sairam.com / roshan123 (Technician)
-- ============================================================

-- Ensure pgcrypto extension is enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Disable triggers during wipe
SET session_replication_role = 'replica';

-- ------------------------------------------------------------
-- 1. DROP EXISTING OBJECTS
-- ------------------------------------------------------------
DROP TABLE IF EXISTS public.inventory_movements CASCADE;
DROP TABLE IF EXISTS public.inventory_items CASCADE;
DROP TABLE IF EXISTS public.employees CASCADE;
DROP TABLE IF EXISTS public.settings CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.expenses CASCADE;
DROP TABLE IF EXISTS public.expense_categories CASCADE;
DROP TABLE IF EXISTS public.payments CASCADE;
DROP TABLE IF EXISTS public.complaint_timeline CASCADE;
DROP TABLE IF EXISTS public.complaints CASCADE;
DROP TABLE IF EXISTS public.customers CASCADE;
DROP TABLE IF EXISTS public.user_roles CASCADE;
DROP TABLE IF EXISTS public.role_permissions CASCADE;
DROP TABLE IF EXISTS public.permissions CASCADE;
DROP TABLE IF EXISTS public.roles CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;
DROP TABLE IF EXISTS public.companies CASCADE;
DROP TABLE IF EXISTS public.user_credentials CASCADE;
DROP TABLE IF EXISTS public.issue_category_history CASCADE;

DROP FUNCTION IF EXISTS public.authenticate_user(text, text) CASCADE;
DROP FUNCTION IF EXISTS public.create_user_credential(uuid, uuid, text, text, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.verify_password(text, text) CASCADE;
DROP FUNCTION IF EXISTS public.set_password_hash(uuid, text) CASCADE;
DROP FUNCTION IF EXISTS public.reset_user_password(text, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_next_complaint_id(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.user_company_id() CASCADE;
DROP FUNCTION IF EXISTS public.user_has_permission(text) CASCADE;
DROP FUNCTION IF EXISTS public.user_has_role(text) CASCADE;
DROP FUNCTION IF EXISTS public.handle_updated_at() CASCADE;

-- Re-enable triggers
SET session_replication_role = 'origin';

-- ------------------------------------------------------------
-- 2. CREATE SCHEMAS & TABLES
-- ------------------------------------------------------------

-- Companies
CREATE TABLE public.companies (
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

-- Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Roles
CREATE TABLE public.roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- Permissions
CREATE TABLE public.permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  description text,
  module text NOT NULL DEFAULT 'general',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Role Permissions Join
CREATE TABLE public.role_permissions (
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

-- User Roles Join
CREATE TABLE public.user_roles (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);

-- Customers
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  phone text NOT NULL,
  customer_name text,
  building_name text,
  flat_number text,
  address text,
  area text,
  landmark text,
  whatsapp_number text,
  alternate_number text,
  map_location text,
  notes text,
  preferred_technician_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, phone)
);

-- Employees
CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  employee_id text,
  full_name text NOT NULL,
  mobile_number text,
  email text,
  address text,
  emergency_contact text,
  role text,
  status text NOT NULL DEFAULT 'Active',
  joining_date date NOT NULL DEFAULT CURRENT_DATE,
  profile_photo_url text,
  skills text[],
  salary numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Complaints
CREATE TABLE public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  complaint_number text NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  phone text NOT NULL,
  issue_category text NOT NULL,
  issue_description text,
  assigned_to uuid,
  assigned_to_name text,
  preferred_date date NOT NULL,
  preferred_time text,
  priority text NOT NULL DEFAULT 'Medium',
  status text NOT NULL DEFAULT 'New',
  notes text,
  work_done text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz
);

-- Complaint Timeline
CREATE TABLE public.complaint_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  action text NOT NULL,
  description text,
  old_value text,
  new_value text,
  performed_by uuid,
  performed_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Payments
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  complaint_id uuid REFERENCES public.complaints(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  receipt_number text,
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method text NOT NULL DEFAULT 'Cash',
  payment_status text NOT NULL DEFAULT 'Received',
  cheque_number text,
  cheque_date date,
  bank_name text,
  transaction_id text,
  is_advance boolean NOT NULL DEFAULT false,
  parent_payment_id uuid REFERENCES public.payments(id) ON DELETE SET NULL,
  notes text,
  collected_by uuid,
  collected_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Expense Categories
CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

-- Expenses
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  category_name text,
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  employee_id uuid,
  employee_name text,
  notes text,
  bill_url text,
  approval_status text NOT NULL DEFAULT 'Approved',
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid,
  created_by_name text,
  expense_type text NOT NULL DEFAULT 'Miscellaneous',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid,
  type text NOT NULL,
  title text NOT NULL,
  message text,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Audit Logs
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid,
  user_name text,
  user_role text,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  old_value jsonb,
  new_value jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Settings
CREATE TABLE public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, key)
);

-- Inventory Items
CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  purchase_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  selling_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  supplier text,
  low_stock_threshold integer NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Inventory Movements
CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL,
  quantity integer NOT NULL,
  reference_type text,
  reference_id uuid,
  notes text,
  performed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- User Credentials Table (Local Application Authentication)
CREATE TABLE public.user_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'Technician',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, email)
);

-- Issue Category History
CREATE TABLE public.issue_category_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_text text NOT NULL,
  usage_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, category_text)
);

-- ------------------------------------------------------------
-- 3. INDEXES
-- ------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_customers_company ON public.customers(company_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_area ON public.customers(area);
CREATE INDEX IF NOT EXISTS idx_customers_building ON public.customers(building_name);

CREATE INDEX IF NOT EXISTS idx_complaints_company ON public.complaints(company_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned ON public.complaints(assigned_to);
CREATE INDEX IF NOT EXISTS idx_complaints_customer ON public.complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_date ON public.complaints(preferred_date);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON public.complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_number ON public.complaints(complaint_number);

CREATE INDEX IF NOT EXISTS idx_timeline_complaint ON public.complaint_timeline(complaint_id);

CREATE INDEX IF NOT EXISTS idx_payments_company ON public.payments(company_id);
CREATE INDEX IF NOT EXISTS idx_payments_complaint ON public.payments(complaint_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(payment_status);
CREATE INDEX IF NOT EXISTS idx_payments_method ON public.payments(payment_method);

CREATE INDEX IF NOT EXISTS idx_expenses_company ON public.expenses(company_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category_id);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_company ON public.notifications(company_id);

CREATE INDEX IF NOT EXISTS idx_audit_company ON public.audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON public.audit_logs(created_at);

CREATE INDEX IF NOT EXISTS idx_employees_company ON public.employees(company_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);

CREATE INDEX IF NOT EXISTS idx_inventory_company ON public.inventory_items(company_id);
CREATE INDEX IF NOT EXISTS idx_movements_item ON public.inventory_movements(item_id);

-- ------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------
-- Enable RLS on all tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_timeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_category_history ENABLE ROW LEVEL SECURITY;

-- Permissive public-anon policies (matches fix_rls_allow_anon.sql)
CREATE POLICY "anon_companies" ON public.companies FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_profiles" ON public.profiles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_roles" ON public.roles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_permissions" ON public.permissions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_role_permissions" ON public.role_permissions FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_user_roles" ON public.user_roles FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_customers" ON public.customers FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_employees" ON public.employees FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_complaints" ON public.complaints FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_complaint_timeline" ON public.complaint_timeline FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_payments" ON public.payments FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_expense_categories" ON public.expense_categories FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_expenses" ON public.expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_notifications" ON public.notifications FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_audit_logs" ON public.audit_logs FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_settings" ON public.settings FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_inventory_items" ON public.inventory_items FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_inventory_movements" ON public.inventory_movements FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_user_credentials" ON public.user_credentials FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon_issue_category_history" ON public.issue_category_history FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ------------------------------------------------------------
-- 5. HELPER FUNCTIONS & TRIGGERS
-- ------------------------------------------------------------

-- updated_at trigger helper
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Apply triggers
CREATE TRIGGER companies_updated_at BEFORE UPDATE ON public.companies FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER roles_updated_at BEFORE UPDATE ON public.roles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER customers_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER complaints_updated_at BEFORE UPDATE ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER employees_updated_at BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER inventory_updated_at BEFORE UPDATE ON public.inventory_items FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Sequential Complaint number generator
CREATE OR REPLACE FUNCTION public.get_next_complaint_id(p_company_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year int := EXTRACT(YEAR FROM now());
  v_count int;
  v_id text;
BEGIN
  SELECT COUNT(*) + 1 INTO v_count
  FROM public.complaints
  WHERE company_id = p_company_id
    AND EXTRACT(YEAR FROM created_at) = v_year;

  v_id := 'SRS-' || v_year || '-' || lpad(v_count::text, 6, '0');
  RETURN v_id;
END;
$$;

-- Authenticate user RPC function (latest version with schema qualifying crypt)
CREATE OR REPLACE FUNCTION public.authenticate_user(input_email text, input_password text)
RETURNS TABLE (
  id uuid,
  company_id uuid,
  employee_id uuid,
  email text,
  full_name text,
  role text,
  is_active boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id uuid;
  v_company_id uuid;
  v_employee_id uuid;
  v_email text;
  v_full_name text;
  v_role text;
  v_is_active boolean;
  v_hash text;
BEGIN
  SELECT uc.id, uc.company_id, uc.employee_id, uc.email, uc.full_name, uc.role, uc.is_active, uc.password_hash
  INTO v_id, v_company_id, v_employee_id, v_email, v_full_name, v_role, v_is_active, v_hash
  FROM public.user_credentials uc
  WHERE lower(uc.email) = lower(input_email)
  AND uc.is_active = true
  LIMIT 1;

  IF v_id IS NULL THEN
    RETURN;
  END IF;

  IF v_hash = crypt(input_password, v_hash) THEN
    RETURN QUERY
    SELECT v_id, v_company_id, v_employee_id, v_email, v_full_name, v_role, v_is_active;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.authenticate_user TO anon, authenticated;

-- Create User Credential atomic helper
CREATE OR REPLACE FUNCTION public.create_user_credential(
  p_company_id uuid,
  p_employee_id uuid,
  p_email text,
  p_password text,
  p_full_name text,
  p_role text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  new_id uuid;
BEGIN
  INSERT INTO public.user_credentials (
    company_id, employee_id, email, password_hash,
    full_name, role, is_active
  )
  VALUES (
    p_company_id, p_employee_id, lower(p_email),
    crypt(p_password, gen_salt('bf')),
    p_full_name, p_role, true
  )
  RETURNING id INTO new_id;

  RETURN new_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_user_credential TO anon, authenticated;

-- Verify password helper
CREATE OR REPLACE FUNCTION public.verify_password(input_email text, input_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  stored_hash text;
BEGIN
  SELECT password_hash INTO stored_hash
  FROM public.user_credentials
  WHERE lower(email) = lower(input_email)
  AND is_active = true
  LIMIT 1;

  IF stored_hash IS NULL THEN
    RETURN false;
  END IF;

  RETURN stored_hash = crypt(input_password, stored_hash);
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_password TO anon, authenticated;

-- Set password hash helper
CREATE OR REPLACE FUNCTION public.set_password_hash(cred_id uuid, plain_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  UPDATE public.user_credentials
  SET password_hash = crypt(plain_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = cred_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_password_hash TO anon, authenticated;

-- Reset user password helper
CREATE OR REPLACE FUNCTION public.reset_user_password(target_email text, new_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  cred_id uuid;
BEGIN
  SELECT id INTO cred_id
  FROM public.user_credentials
  WHERE lower(email) = lower(target_email)
  LIMIT 1;

  IF cred_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.user_credentials
  SET password_hash = crypt(new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = cred_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_user_password TO anon, authenticated;

-- ------------------------------------------------------------
-- 6. SEED DATA
-- ------------------------------------------------------------

-- Seed default company with explicit ID
INSERT INTO public.companies (id, name, address, phone, email)
VALUES ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Sai Ram Sales & Service', 'Main Branch', '+919999999999', 'admin@sairam.com')
ON CONFLICT (id) DO NOTHING;

-- Seed system roles
INSERT INTO public.roles (company_id, name, description, is_system)
VALUES
  ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Super Admin', 'Full system access', true),
  ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Admin', 'Company administrator', true),
  ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Manager', 'Manager level access', true),
  ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Technician', 'Field technician', true),
  ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'Accountant', 'Finance and accounting', true)
ON CONFLICT (company_id, name) DO NOTHING;

-- Seed permissions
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

-- Attach permissions to Super Admin role
DO $$
DECLARE
  v_role_id uuid;
  v_perm record;
BEGIN
  SELECT id INTO v_role_id FROM public.roles WHERE company_id = '01fb4af2-e818-4882-9d5d-0acd765e0ad1' AND name = 'Super Admin';
  FOR v_perm IN SELECT id FROM public.permissions LOOP
    INSERT INTO public.role_permissions (role_id, permission_id)
    VALUES (v_role_id, v_perm.id)
    ON CONFLICT DO NOTHING;
  END LOOP;
END $$;

-- Attach permissions to other system roles
DO $$
DECLARE
  v_company_id uuid := '01fb4af2-e818-4882-9d5d-0acd765e0ad1';
BEGIN
  -- Admin permissions (all permissions)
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

-- Seed default settings & categories
DO $$
DECLARE
  v_cat text;
  v_cats text[] := ARRAY['Fuel','Material','Rent','Household Items','Salary','Office','Transport','Tea','Miscellaneous','Maintenance','Travel'];
  v_complaint_cats text[] := ARRAY['Fan','Light','Tube Light','Switch','MCB','Wiring','Motor','Water Pump','Door Bell','Socket','Other'];
  v_priorities text[] := ARRAY['Low','Medium','High','Emergency'];
  v_payment_methods text[] := ARRAY['Cash','UPI','Bank Transfer','Cheque'];
BEGIN
  FOREACH v_cat IN ARRAY v_cats LOOP
    INSERT INTO public.expense_categories (company_id, name)
    VALUES ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', v_cat)
    ON CONFLICT (company_id, name) DO NOTHING;
  END LOOP;

  INSERT INTO public.settings (company_id, key, value) VALUES
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'business_hours', to_jsonb(v_cats)),
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'complaint_categories', to_jsonb(v_complaint_cats)),
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'priorities', to_jsonb(v_priorities)),
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'payment_methods', to_jsonb(v_payment_methods)),
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'whatsapp_template', to_jsonb('Hello {{customer}}, your complaint {{complaint_id}} for {{issue}} has been assigned to {{employee}}.'::text)),
    ('01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'whatsapp_completion_template', to_jsonb('Hello {{customer}}, work done: {{work_done}}. Amount: {{amount}} via {{payment_method}}. Thank you.'::text))
  ON CONFLICT (company_id, key) DO NOTHING;
END $$;

-- ------------------------------------------------------------
-- 7. SEED USERS & EMPLOYEES
-- ------------------------------------------------------------

-- Seed Super Admin Credential
INSERT INTO public.user_credentials (company_id, email, password_hash, full_name, role, is_active)
VALUES (
  '01fb4af2-e818-4882-9d5d-0acd765e0ad1', 
  'admin@sairam.com',
  crypt('admin123', gen_salt('bf')), 
  'Super Admin', 
  'Super Admin', 
  true
) ON CONFLICT (company_id, email) DO UPDATE
SET password_hash = crypt('admin123', gen_salt('bf'));

-- Seed Admin Employee + Credential (Nikesh)
DO $$
DECLARE
  v_emp_id uuid := 'a1111111-1111-1111-1111-111111111111';
BEGIN
  INSERT INTO public.employees (id, company_id, employee_id, full_name, mobile_number, email, role, status, joining_date, salary)
  VALUES (
    v_emp_id,
    '01fb4af2-e818-4882-9d5d-0acd765e0ad1',
    'EMP-001',
    'Nikesh',
    '+919876543210',
    'nikesh@sairam.com',
    'Admin',
    'Active',
    CURRENT_DATE,
    50000
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_credentials (company_id, employee_id, email, password_hash, full_name, role, is_active)
  VALUES (
    '01fb4af2-e818-4882-9d5d-0acd765e0ad1',
    v_emp_id,
    'nikesh@sairam.com',
    crypt('nikesh123', gen_salt('bf')),
    'Nikesh',
    'Admin',
    true
  ) ON CONFLICT (company_id, email) DO UPDATE
  SET password_hash = crypt('nikesh123', gen_salt('bf')), employee_id = v_emp_id;
END $$;

-- Seed Technician Employee + Credential (Roshan)
DO $$
DECLARE
  v_emp_id uuid := 'b2222222-2222-2222-2222-222222222222';
BEGIN
  INSERT INTO public.employees (id, company_id, employee_id, full_name, mobile_number, email, role, status, joining_date, salary)
  VALUES (
    v_emp_id,
    '01fb4af2-e818-4882-9d5d-0acd765e0ad1',
    'EMP-002',
    'Roshan',
    '+919876543211',
    'roshan@sairam.com',
    'Technician',
    'Active',
    CURRENT_DATE,
    25000
  ) ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_credentials (company_id, employee_id, email, password_hash, full_name, role, is_active)
  VALUES (
    '01fb4af2-e818-4882-9d5d-0acd765e0ad1',
    v_emp_id,
    'roshan@sairam.com',
    crypt('roshan123', gen_salt('bf')),
    'Roshan',
    'Technician',
    true
  ) ON CONFLICT (company_id, email) DO UPDATE
  SET password_hash = crypt('roshan123', gen_salt('bf')), employee_id = v_emp_id;
END $$;

-- Enable realtime for key tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_timeline;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
