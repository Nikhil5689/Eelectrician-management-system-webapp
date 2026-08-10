-- Fix: The manually-created admin@sairam.com user has no auth.identities row,
-- which causes GoTrue to return "Database error querying schema" on login.
-- Insert the missing email identity so password auth works.

INSERT INTO auth.identities (
  provider_id,
  user_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
SELECT
  u.id::text,
  u.id,
  jsonb_build_object(
    'sub', u.id::text,
    'email', u.email,
    'email_verified', true
  ),
  'email',
  now(),
  now(),
  now()
FROM auth.users u
WHERE u.email = 'admin@sairam.com'
  AND NOT EXISTS (
    SELECT 1 FROM auth.identities i WHERE i.user_id = u.id
  );

-- Verify
SELECT u.email, i.provider, i.email
FROM auth.users u
LEFT JOIN auth.identities i ON i.user_id = u.id
WHERE u.email = 'admin@sairam.com';
