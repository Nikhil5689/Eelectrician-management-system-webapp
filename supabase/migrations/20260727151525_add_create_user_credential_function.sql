/*
# Add create_user_credential function

## Purpose
Creates a single PostgreSQL function that inserts a new user credential
with a properly hashed password in one atomic operation. This replaces
the two-step insert + set_password_hash approach which can fail from the
frontend anon key.

## Security
- SECURITY DEFINER so it can write to user_credentials
- Hashes password using bcrypt (gen_salt('bf'))
- Returns the new credential id
*/
CREATE OR REPLACE FUNCTION create_user_credential(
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
AS $$
DECLARE
  new_id uuid;
BEGIN
  INSERT INTO user_credentials (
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

GRANT EXECUTE ON FUNCTION create_user_credential TO anon, authenticated;
