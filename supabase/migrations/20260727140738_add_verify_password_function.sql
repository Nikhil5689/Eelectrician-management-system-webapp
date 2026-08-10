/*
# Add verify_password function

## Purpose
Creates a PostgreSQL function that verifies a user's password against
the stored hash in user_credentials. Used by the frontend login flow.

## Security
- The function only checks credentials, does not expose password hashes
- Returns boolean (true if password matches)
*/
CREATE OR REPLACE FUNCTION verify_password(input_email text, input_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  stored_hash text;
BEGIN
  SELECT password_hash INTO stored_hash
  FROM user_credentials
  WHERE lower(email) = lower(input_email)
  AND is_active = true
  LIMIT 1;

  IF stored_hash IS NULL THEN
    RETURN false;
  END IF;

  RETURN stored_hash = crypt(input_password, stored_hash);
END;
$$;

GRANT EXECUTE ON FUNCTION verify_password TO anon, authenticated;
