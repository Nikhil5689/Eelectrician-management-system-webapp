/*
# Drop blocking FK constraints on payments and expenses

## Problem
payments.collected_by and expenses.created_by have FK constraints
referencing profiles(id). Non-admin users (employees) have IDs from
the employees table, not profiles, so these FKs block inserts.

## Solution
Drop these 2 FK constraints so the UUID columns accept any valid UUID.
*/

ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_collected_by_fkey;
ALTER TABLE expenses DROP CONSTRAINT IF EXISTS expenses_created_by_fkey;
