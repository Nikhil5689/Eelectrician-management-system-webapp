/*
# Add user credentials, issue category history, and tracking columns

## Purpose
1. user_credentials table: Stores email/password for employee login
2. issue_category_history table: Stores all issue categories ever used, for autocomplete
3. Add collected_by_name to payments: Track who collected each payment by name
4. Add created_by_name to expenses: Track who created each expense by name
*/

-- 1. User credentials table
CREATE TABLE IF NOT EXISTS user_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES employees(id) ON DELETE SET NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'Technician',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE user_credentials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_user_credentials" ON user_credentials;
CREATE POLICY "select_user_credentials" ON user_credentials FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_user_credentials" ON user_credentials;
CREATE POLICY "insert_user_credentials" ON user_credentials
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_user_credentials" ON user_credentials;
CREATE POLICY "update_user_credentials" ON user_credentials
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_user_credentials" ON user_credentials;
CREATE POLICY "delete_user_credentials" ON user_credentials
  FOR DELETE TO anon, authenticated USING (true);

CREATE UNIQUE INDEX IF NOT EXISTS user_credentials_email_company_idx
  ON user_credentials(company_id, lower(email));

-- 2. Issue category history table
CREATE TABLE IF NOT EXISTS issue_category_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  category_text text NOT NULL,
  usage_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE issue_category_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_issue_history" ON issue_category_history;
CREATE POLICY "select_issue_history" ON issue_category_history
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "insert_issue_history" ON issue_category_history;
CREATE POLICY "insert_issue_history" ON issue_category_history
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "update_issue_history" ON issue_category_history;
CREATE POLICY "update_issue_history" ON issue_category_history
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "delete_issue_history" ON issue_category_history;
CREATE POLICY "delete_issue_history" ON issue_category_history
  FOR DELETE TO anon, authenticated USING (true);

CREATE UNIQUE INDEX IF NOT EXISTS issue_cat_company_text_idx
  ON issue_category_history(company_id, lower(category_text));

-- 3. Add collected_by_name to payments
ALTER TABLE payments ADD COLUMN IF NOT EXISTS collected_by_name text;

-- 4. Add created_by_name to expenses
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_by_name text;

-- 5. Create the super admin credential
INSERT INTO user_credentials (company_id, email, password_hash, full_name, role, is_active)
SELECT '01fb4af2-e818-4882-9d5d-0acd765e0ad1', 'admin@sairam.com',
       crypt('admin123', gen_salt('bf')), 'Super Admin', 'Super Admin', true
WHERE NOT EXISTS (
  SELECT 1 FROM user_credentials
  WHERE email = 'admin@sairam.com'
  AND company_id = '01fb4af2-e818-4882-9d5d-0acd765e0ad1'
);
