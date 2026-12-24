-- Allow department assignments without a designation.
-- Matches the existing FK definition (ON DELETE SET NULL).
ALTER TABLE public.staff_department_assignments
  ALTER COLUMN designation_id DROP NOT NULL;

NOTIFY pgrst, 'reload schema';
