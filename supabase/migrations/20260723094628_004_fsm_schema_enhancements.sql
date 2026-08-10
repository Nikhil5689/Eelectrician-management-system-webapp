-- FSM Schema Enhancement: Add fields for photos, completion validation, customer location, employee salary

-- ============================================================
-- CUSTOMERS: Add alternate number, map location
-- ============================================================
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS alternate_number text;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS map_location text;

-- ============================================================
-- COMPLAINTS: Add before/after photos, labour/material amounts, created_by_name
-- ============================================================
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS before_photos text[];
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS after_photos text[];
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS labour_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (labour_amount >= 0);
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS material_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (material_amount >= 0);
ALTER TABLE public.complaints ADD COLUMN IF NOT EXISTS created_by_name text;

-- ============================================================
-- EMPLOYEES: Add salary field
-- ============================================================
ALTER TABLE public.employees ADD COLUMN IF NOT EXISTS salary numeric(12,2) NOT NULL DEFAULT 0 CHECK (salary >= 0);

-- ============================================================
-- EXPENSES: Add expense_type for categorized finance reporting
-- ============================================================
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS expense_type text NOT NULL DEFAULT 'Miscellaneous';
