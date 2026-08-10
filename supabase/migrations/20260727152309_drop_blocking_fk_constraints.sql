/*
# Drop blocking foreign key constraints on complaints and timeline

## Problem
The complaints table has FK constraints on assigned_to and created_by
referencing profiles(id). When a non-admin user (employee) creates a
complaint, their user ID comes from the employees table, not profiles.
This causes a FK violation and the complaint creation fails silently.

Similarly, complaint_timeline.performed_by has a FK to profiles(id)
which blocks timeline entries for non-profile users.

## Solution
Drop these 3 FK constraints so the UUID columns accept any valid UUID
(whether it comes from profiles or employees). The columns remain
nullable and the app logic handles the association by name.

## Tables affected
- complaints: drop complaints_assigned_to_fkey, complaints_created_by_fkey
- complaint_timeline: drop complaint_timeline_performed_by_fkey
*/

ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_assigned_to_fkey;
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_created_by_fkey;
ALTER TABLE complaint_timeline DROP CONSTRAINT IF EXISTS complaint_timeline_performed_by_fkey;
