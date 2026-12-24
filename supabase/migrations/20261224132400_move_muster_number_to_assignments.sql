-- Move muster_number to staff_department_assignments so shared/multi-department
-- staff can hold a different muster number per department.
--
-- Safety guarantees:
--   * Does NOT delete, archive, or remove any records from any table.
--   * Does NOT drop or modify existing data in staff_profiles.muster_number
--     (kept intact as fallback for backward compatibility).
--   * Only copies muster_number for active (non-deleted, non-archived) staff
--     and active assignments, so soft-deleted/archived duplicate profiles never
--     collide with live staff.
--   * Idempotent: safe to run more than once.

-- 1. Add nullable muster_number column on staff_department_assignments
ALTER TABLE public.staff_department_assignments
  ADD COLUMN IF NOT EXISTS muster_number integer;

ALTER TABLE public.staff_department_assignments
  DROP CONSTRAINT IF EXISTS staff_department_assignments_muster_number_nonneg;

ALTER TABLE public.staff_department_assignments
  ADD CONSTRAINT staff_department_assignments_muster_number_nonneg
  CHECK (muster_number IS NULL OR muster_number >= 0);

-- 2. Backfill existing muster numbers ONLY for active staff & active assignments,
--    without modifying staff_profiles or overwriting any already-set value.
UPDATE public.staff_department_assignments AS sda
SET muster_number = sp.muster_number
FROM public.staff_profiles AS sp
WHERE sp.id = sda.staff_id
  AND sda.muster_number IS NULL
  AND sda.deleted_at IS NULL
  AND sda.status <> 'archived'
  AND sp.deleted_at IS NULL
  AND sp.status <> 'archived'
  AND sp.muster_number IS NOT NULL;

-- 3. In case an earlier partial run copied a muster_number onto an assignment
--    belonging to a soft-deleted or archived staff profile, clear ONLY that
--    copied assignment muster_number (row itself is NOT deleted or modified).
UPDATE public.staff_department_assignments AS sda
SET muster_number = NULL
FROM public.staff_profiles AS sp
WHERE sp.id = sda.staff_id
  AND sda.muster_number IS NOT NULL
  AND (sp.deleted_at IS NOT NULL OR sp.status = 'archived');

-- 4. Remove the earlier cross-table trigger (if applied) in favour of a native
--    partial unique index directly on staff_department_assignments.
DROP TRIGGER IF EXISTS trg_staff_profiles_muster_unique ON public.staff_profiles;
DROP TRIGGER IF EXISTS trg_staff_assignments_muster_unique ON public.staff_department_assignments;
DROP FUNCTION IF EXISTS public.check_muster_number_unique_per_department();

-- 5. Enforce unique (department_id, muster_number) across active rows only
--    (soft-deleted and archived rows do not block reuse).
CREATE UNIQUE INDEX IF NOT EXISTS staff_assignments_dept_muster_unique
  ON public.staff_department_assignments (department_id, muster_number)
  WHERE deleted_at IS NULL
    AND status <> 'archived'
    AND muster_number IS NOT NULL;

-- 6. Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';

-- Optional read-only verification queries (run separately in SQL Editor):
-- SELECT COUNT(*) AS assignments_with_muster
-- FROM public.staff_department_assignments
-- WHERE deleted_at IS NULL AND muster_number IS NOT NULL;
--
-- SELECT COUNT(*) AS staff_with_muster_still_intact
-- FROM public.staff_profiles
-- WHERE deleted_at IS NULL AND muster_number IS NOT NULL;
