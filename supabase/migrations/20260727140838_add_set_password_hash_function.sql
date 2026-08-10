/*
# Add set_password_hash function

## Purpose
Creates a PostgreSQL function that properly hashes a password using bcrypt
and stores it in user_credentials. Used when creating employee credentials.

## Security
- SECURITY DEFINER so it can write to user_credentials
- Only callable by anon and authenticated roles
*/
CREATE OR REPLACE FUNCTION set_password_hash(cred_id uuid, plain_password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE user_credentials
  SET password_hash = crypt(plain_password, gen_salt('bf')),
      updated_at = now()
  WHERE id = cred_id;
END;
$$;

GRANT EXECUTE ON FUNCTION set_password_hash TO anon, authenticated;
