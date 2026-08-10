/*
# Authenticate user + reset password functions

## Purpose
1. authenticate_user: Single-call login that verifies email+password and
   returns the user's full credential row. Replaces the fragile two-step
   query+verify approach.
2. reset_user_password: Allows admin to reset an employee's password.

## Security
- SECURITY DEFINER for both functions
- authenticate_user only returns non-sensitive columns
- Both callable by anon and authenticated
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
AS $$
DECLARE
  stored_hash text;
  cred_record RECORD;
BEGIN
  SELECT id, company_id, employee_id, email, full_name, role, is_active, password_hash
  INTO cred_record
  FROM user_credentials
  WHERE lower(email) = lower(input_email)
  AND is_active = true
  LIMIT 1;

  IF cred_record IS NULL THEN
    RETURN;
  END IF;

  IF cred_record.password_hash = crypt(input_password, cred_record.password_hash) THEN
    RETURN QUERY
    SELECT cred_record.id, cred_record.company_id, cred_record.employee_id,
           cred_record.email, cred_record.full_name, cred_record.role,
           cred_record.is_active;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION authenticate_user TO anon, authenticated;


CREATE OR REPLACE FUNCTION reset_user_password(target_email text, new_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  cred_id uuid;
BEGIN
  SELECT id INTO cred_id
  FROM user_credentials
  WHERE lower(email) = lower(target_email)
  LIMIT 1;

  IF cred_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE user_credentials
  SET password_hash = crypt(new_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = cred_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION reset_user_password TO anon, authenticated;
