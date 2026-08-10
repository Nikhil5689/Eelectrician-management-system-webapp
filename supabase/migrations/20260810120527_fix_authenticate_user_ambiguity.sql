/*
# Fix authenticate_user column ambiguity

## Problem
The function parameters `input_email` and `input_password` are fine,
but the SELECT INTO uses bare column names which conflict with PL/pgSQL
variable names. Need to alias the record columns explicitly.
*/

CREATE OR REPLACE FUNCTION authenticate_user(input_email text, input_password text)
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
SET search_path = public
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
  FROM user_credentials uc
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

GRANT EXECUTE ON FUNCTION authenticate_user TO anon, authenticated;