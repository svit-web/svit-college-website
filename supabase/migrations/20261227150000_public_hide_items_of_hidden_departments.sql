-- Audit batch 3, group 1: items of a draft, archived or trashed department stayed public. Department
-- events even linked to a 404, because the visitor's query could not read the department's code.
-- Visitors now see a department's items only while the department itself is public. Items without a
-- department are unaffected. Signed-in admins use other policies, so the admin panel does not change.
--
-- Left out on purpose: placed_students and mous. They are college records (placement totals, signed
-- agreements) that stay true when a department closes, and they do not link to the department.

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'achievements', 'courses', 'events', 'facilities', 'gallery_albums', 'posts',
    'staff_department_assignments', 'student_clubs'
  ] LOOP
    EXECUTE format(
      $p$ALTER POLICY %I ON public.%I USING (
        status = 'published' AND deleted_at IS NULL
        AND (
          department_id IS NULL
          OR department_id IN (
            SELECT d.id FROM public.departments d
            WHERE d.status = 'published' AND d.deleted_at IS NULL
          )
        )
      )$p$,
      'Public read published ' || t, t
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
