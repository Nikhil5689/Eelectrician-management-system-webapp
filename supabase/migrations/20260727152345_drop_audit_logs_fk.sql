/*
# Drop blocking FK constraint on audit_logs.user_id

## Problem
audit_logs.user_id has FK to profiles(id). Non-admin users have IDs
from employees table, blocking audit log entries.

## Solution
Drop the FK constraint.
*/

ALTER TABLE audit_logs DROP CONSTRAINT IF EXISTS audit_logs_user_id_fkey;
