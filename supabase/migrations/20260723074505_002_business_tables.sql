/*
# Business Schema: Customers, Complaints, Timeline, Payments, Expenses, Notifications, AuditLogs, Settings, Employees, Inventory

1. New Tables
- `customers`: Company-scoped, phone is primary identifier (unique per company).
- `complaints`: Service complaints with auto-generated sequential ID.
- `complaint_timeline`: Immutable activity log per complaint.
- `payments`: Payments with split/advance/partial support.
- `expense_categories`: Company-scoped category list.
- `expenses`: Expense records with approval workflow.
- `notifications`: In-app notification center.
- `audit_logs`: Immutable audit trail.
- `settings`: Company-level JSONB settings.
- `employees`: Employee records with skills, status, photo.
- `inventory_items`: Stock items with low-stock alerts.
- `inventory_movements`: Stock movement history.
2. Security
- RLS on all tables, company-scoped.
- Technicians restricted to own complaints.
- Audit logs and timeline are insert-only.
3. Notes
- Complaint ID sequence via get_next_complaint_id().
- Expense categories and default settings seeded.
*/

-- ============================================================
-- CUSTOMERS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.customers (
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
  notes text,
  preferred_technician_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, phone)
);

CREATE INDEX IF NOT EXISTS idx_customers_company ON public.customers(company_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_area ON public.customers(area);
CREATE INDEX IF NOT EXISTS idx_customers_building ON public.customers(building_name);

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_customers" ON public.customers;
CREATE POLICY "select_customers" ON public.customers FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_customers" ON public.customers;
CREATE POLICY "insert_customers" ON public.customers FOR INSERT
  TO authenticated WITH CHECK (company_id = public.user_company_id());

DROP POLICY IF EXISTS "update_customers" ON public.customers;
CREATE POLICY "update_customers" ON public.customers FOR UPDATE
  TO authenticated USING (company_id = public.user_company_id())
  WITH CHECK (company_id = public.user_company_id());

DROP POLICY IF EXISTS "delete_customers" ON public.customers;
CREATE POLICY "delete_customers" ON public.customers FOR DELETE
  TO authenticated USING (company_id = public.user_company_id() AND public.user_has_permission('manage_customers'));

-- ============================================================
-- COMPLAINT ID SEQUENCE FUNCTION
-- ============================================================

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

-- ============================================================
-- COMPLAINTS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  complaint_number text NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  phone text NOT NULL,
  issue_category text NOT NULL,
  issue_description text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_to_name text,
  preferred_date date NOT NULL,
  preferred_time text,
  priority text NOT NULL DEFAULT 'Medium',
  status text NOT NULL DEFAULT 'New',
  notes text,
  work_done text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  closed_at timestamptz,
  cancelled_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_complaints_company ON public.complaints(company_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_assigned ON public.complaints(assigned_to);
CREATE INDEX IF NOT EXISTS idx_complaints_customer ON public.complaints(customer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_date ON public.complaints(preferred_date);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON public.complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_number ON public.complaints(complaint_number);

ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_complaints" ON public.complaints;
CREATE POLICY "select_complaints" ON public.complaints FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id()
    AND (
      public.user_has_role('Super Admin')
      OR public.user_has_role('Admin')
      OR public.user_has_role('Manager')
      OR public.user_has_role('Accountant')
      OR assigned_to = auth.uid()
      OR created_by = auth.uid()
    )
  );

DROP POLICY IF EXISTS "insert_complaints" ON public.complaints;
CREATE POLICY "insert_complaints" ON public.complaints FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id()
    AND public.user_has_permission('create_complaint')
  );

DROP POLICY IF EXISTS "update_complaints" ON public.complaints;
CREATE POLICY "update_complaints" ON public.complaints FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND (
      public.user_has_permission('edit_complaint')
      OR assigned_to = auth.uid()
    )
  ) WITH CHECK (
    company_id = public.user_company_id()
  );

DROP POLICY IF EXISTS "delete_complaints" ON public.complaints;
CREATE POLICY "delete_complaints" ON public.complaints FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('delete_complaint')
  );

-- ============================================================
-- COMPLAINT TIMELINE (immutable)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.complaint_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  complaint_id uuid NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  action text NOT NULL,
  description text,
  old_value text,
  new_value text,
  performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  performed_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_timeline_complaint ON public.complaint_timeline(complaint_id);

ALTER TABLE public.complaint_timeline ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_timeline" ON public.complaint_timeline;
CREATE POLICY "select_timeline" ON public.complaint_timeline FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_timeline" ON public.complaint_timeline;
CREATE POLICY "insert_timeline" ON public.complaint_timeline FOR INSERT
  TO authenticated WITH CHECK (company_id = public.user_company_id());

-- ============================================================
-- PAYMENTS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.payments (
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
  collected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_company ON public.payments(company_id);
CREATE INDEX IF NOT EXISTS idx_payments_complaint ON public.payments(complaint_id);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON public.payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(payment_status);
CREATE INDEX IF NOT EXISTS idx_payments_method ON public.payments(payment_method);

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_payments" ON public.payments;
CREATE POLICY "select_payments" ON public.payments FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

DROP POLICY IF EXISTS "insert_payments" ON public.payments;
CREATE POLICY "insert_payments" ON public.payments FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

DROP POLICY IF EXISTS "update_payments" ON public.payments;
CREATE POLICY "update_payments" ON public.payments FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  ) WITH CHECK (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

DROP POLICY IF EXISTS "delete_payments" ON public.payments;
CREATE POLICY "delete_payments" ON public.payments FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

-- ============================================================
-- EXPENSE CATEGORIES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_expense_categories" ON public.expense_categories;
CREATE POLICY "select_expense_categories" ON public.expense_categories FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_expense_categories" ON public.expense_categories;
CREATE POLICY "insert_expense_categories" ON public.expense_categories FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "update_expense_categories" ON public.expense_categories;
CREATE POLICY "update_expense_categories" ON public.expense_categories FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  ) WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "delete_expense_categories" ON public.expense_categories;
CREATE POLICY "delete_expense_categories" ON public.expense_categories FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

-- ============================================================
-- EXPENSES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  category_name text,
  amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  employee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  employee_name text,
  notes text,
  bill_url text,
  approval_status text NOT NULL DEFAULT 'Approved',
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_company ON public.expenses(company_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON public.expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON public.expenses(category_id);

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_expenses" ON public.expenses;
CREATE POLICY "select_expenses" ON public.expenses FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

DROP POLICY IF EXISTS "insert_expenses" ON public.expenses;
CREATE POLICY "insert_expenses" ON public.expenses FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id()
    AND public.user_has_permission('add_expense')
  );

DROP POLICY IF EXISTS "update_expenses" ON public.expenses;
CREATE POLICY "update_expenses" ON public.expenses FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  ) WITH CHECK (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

DROP POLICY IF EXISTS "delete_expenses" ON public.expenses;
CREATE POLICY "delete_expenses" ON public.expenses FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_finance')
  );

-- ============================================================
-- NOTIFICATIONS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  message text,
  entity_type text,
  entity_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_company ON public.notifications(company_id);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_notifications" ON public.notifications;
CREATE POLICY "select_notifications" ON public.notifications FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id()
    AND (user_id = auth.uid() OR user_id IS NULL)
  );

DROP POLICY IF EXISTS "insert_notifications" ON public.notifications;
CREATE POLICY "insert_notifications" ON public.notifications FOR INSERT
  TO authenticated WITH CHECK (company_id = public.user_company_id());

DROP POLICY IF EXISTS "update_notifications" ON public.notifications;
CREATE POLICY "update_notifications" ON public.notifications FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND user_id = auth.uid()
  ) WITH CHECK (
    company_id = public.user_company_id()
  );

DROP POLICY IF EXISTS "delete_notifications" ON public.notifications;
CREATE POLICY "delete_notifications" ON public.notifications FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND user_id = auth.uid()
  );

-- ============================================================
-- AUDIT LOGS (immutable)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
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

CREATE INDEX IF NOT EXISTS idx_audit_company ON public.audit_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_created ON public.audit_logs(created_at);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_audit_logs" ON public.audit_logs;
CREATE POLICY "select_audit_logs" ON public.audit_logs FOR SELECT
  TO authenticated USING (
    company_id = public.user_company_id()
    AND public.user_has_permission('view_audit_logs')
  );

DROP POLICY IF EXISTS "insert_audit_logs" ON public.audit_logs;
CREATE POLICY "insert_audit_logs" ON public.audit_logs FOR INSERT
  TO authenticated WITH CHECK (company_id = public.user_company_id());

-- ============================================================
-- SETTINGS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  key text NOT NULL,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, key)
);

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_settings" ON public.settings;
CREATE POLICY "select_settings" ON public.settings FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_settings" ON public.settings;
CREATE POLICY "insert_settings" ON public.settings FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "update_settings" ON public.settings;
CREATE POLICY "update_settings" ON public.settings FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  ) WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

DROP POLICY IF EXISTS "delete_settings" ON public.settings;
CREATE POLICY "delete_settings" ON public.settings FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_settings')
  );

-- ============================================================
-- EMPLOYEES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.employees (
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
  notes text,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_company ON public.employees(company_id);
CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_employees" ON public.employees;
CREATE POLICY "select_employees" ON public.employees FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_employees" ON public.employees;
CREATE POLICY "insert_employees" ON public.employees FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_employees')
  );

DROP POLICY IF EXISTS "update_employees" ON public.employees;
CREATE POLICY "update_employees" ON public.employees FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_employees')
  ) WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_employees')
  );

DROP POLICY IF EXISTS "delete_employees" ON public.employees;
CREATE POLICY "delete_employees" ON public.employees FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_employees')
  );

-- ============================================================
-- INVENTORY ITEMS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.inventory_items (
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

CREATE INDEX IF NOT EXISTS idx_inventory_company ON public.inventory_items(company_id);

ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_inventory" ON public.inventory_items;
CREATE POLICY "select_inventory" ON public.inventory_items FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_inventory" ON public.inventory_items;
CREATE POLICY "insert_inventory" ON public.inventory_items FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_inventory')
  );

DROP POLICY IF EXISTS "update_inventory" ON public.inventory_items;
CREATE POLICY "update_inventory" ON public.inventory_items FOR UPDATE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_inventory')
  ) WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_inventory')
  );

DROP POLICY IF EXISTS "delete_inventory" ON public.inventory_items;
CREATE POLICY "delete_inventory" ON public.inventory_items FOR DELETE
  TO authenticated USING (
    company_id = public.user_company_id() AND public.user_has_permission('manage_inventory')
  );

-- ============================================================
-- INVENTORY MOVEMENTS
-- ============================================================

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  movement_type text NOT NULL,
  quantity integer NOT NULL,
  reference_type text,
  reference_id uuid,
  notes text,
  performed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movements_item ON public.inventory_movements(item_id);

ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_movements" ON public.inventory_movements;
CREATE POLICY "select_movements" ON public.inventory_movements FOR SELECT
  TO authenticated USING (company_id = public.user_company_id());

DROP POLICY IF EXISTS "insert_movements" ON public.inventory_movements;
CREATE POLICY "insert_movements" ON public.inventory_movements FOR INSERT
  TO authenticated WITH CHECK (
    company_id = public.user_company_id() AND public.user_has_permission('manage_inventory')
  );

-- ============================================================
-- TRIGGERS: updated_at
-- ============================================================

DROP TRIGGER IF EXISTS customers_updated_at ON public.customers;
CREATE TRIGGER customers_updated_at BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS complaints_updated_at ON public.complaints;
CREATE TRIGGER complaints_updated_at BEFORE UPDATE ON public.complaints
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS payments_updated_at ON public.payments;
CREATE TRIGGER payments_updated_at BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS expenses_updated_at ON public.expenses;
CREATE TRIGGER expenses_updated_at BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS employees_updated_at ON public.employees;
CREATE TRIGGER employees_updated_at BEFORE UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS inventory_updated_at ON public.inventory_items;
CREATE TRIGGER inventory_updated_at BEFORE UPDATE ON public.inventory_items
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ============================================================
-- SEED: EXPENSE CATEGORIES + DEFAULT SETTINGS
-- ============================================================

DO $$
DECLARE
  v_company_id uuid;
  v_cat text;
  v_cats text[] := ARRAY['Fuel','Material','Rent','Household Items','Salary','Office','Transport','Tea','Miscellaneous','Maintenance','Travel'];
  v_complaint_cats text[] := ARRAY['Fan','Light','Tube Light','Switch','MCB','Wiring','Motor','Water Pump','Door Bell','Socket','Other'];
  v_priorities text[] := ARRAY['Low','Medium','High','Emergency'];
  v_payment_methods text[] := ARRAY['Cash','UPI','Bank Transfer','Cheque'];
BEGIN
  SELECT id INTO v_company_id FROM public.companies WHERE name = 'Sai Ram Sales & Service' LIMIT 1;
  IF v_company_id IS NULL THEN
    RETURN;
  END IF;

  FOREACH v_cat IN ARRAY v_cats LOOP
    INSERT INTO public.expense_categories (company_id, name)
    VALUES (v_company_id, v_cat)
    ON CONFLICT (company_id, name) DO NOTHING;
  END LOOP;

  INSERT INTO public.settings (company_id, key, value) VALUES
    (v_company_id, 'business_hours', to_jsonb(v_cats)),
    (v_company_id, 'complaint_categories', to_jsonb(v_complaint_cats)),
    (v_company_id, 'priorities', to_jsonb(v_priorities)),
    (v_company_id, 'payment_methods', to_jsonb(v_payment_methods)),
    (v_company_id, 'whatsapp_template', to_jsonb('Hello {{customer}}, your complaint {{complaint_id}} for {{issue}} has been assigned to {{employee}}.'::text)),
    (v_company_id, 'whatsapp_completion_template', to_jsonb('Hello {{customer}}, work done: {{work_done}}. Amount: {{amount}} via {{payment_method}}. Thank you.'::text))
  ON CONFLICT (company_id, key) DO NOTHING;
END $$;

-- Enable realtime for key tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_timeline;
ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.expenses;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
