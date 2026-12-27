-- Audit batch 2, package D: #24.

-- A department admin only sees assignments of their own departments, so the panel told them a
-- shared person had one department. This lists all of them, and says which ones the caller may
-- change.
CREATE OR REPLACE FUNCTION public.list_staff_departments(p_staff_id uuid)
RETURNS TABLE (department_id uuid, department_name text, can_write boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT d.id, d.name, public.can_write_scoped_record(i.trust_id, c.institute_id, c.id, d.id)
  FROM public.staff_department_assignments sda
  JOIN public.departments d ON d.id = sda.department_id
  JOIN public.colleges c ON c.id = d.college_id
  JOIN public.institutes i ON i.id = c.institute_id
  WHERE sda.staff_id = p_staff_id
    AND sda.deleted_at IS NULL
    AND d.deleted_at IS NULL
    AND public.is_any_admin()
  ORDER BY d.name;
$$;
REVOKE ALL ON FUNCTION public.list_staff_departments(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_staff_departments(uuid) TO authenticated;

-- Moving a whole profile to the trash takes the person out of every department. Only a global
-- admin may do that while someone else's department still has them.
CREATE OR REPLACE FUNCTION public.staff_profiles_guard_trash()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_others text;
BEGIN
  IF OLD.deleted_at IS NOT NULL OR NEW.deleted_at IS NULL
     OR auth.uid() IS NULL OR public.is_global_admin() THEN
    RETURN NEW;
  END IF;
  SELECT string_agg(l.department_name, ', ') INTO v_others
  FROM public.list_staff_departments(NEW.id) l
  WHERE NOT l.can_write;
  IF v_others IS NOT NULL THEN
    RAISE EXCEPTION '% also belongs to %. Nothing was removed. You can only take them out of your own department.',
      concat_ws(' ', NEW.first_name, NEW.last_name), v_others
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.staff_profiles_guard_trash() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER staff_profiles_guard_trash
  BEFORE UPDATE OF deleted_at ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.staff_profiles_guard_trash();

NOTIFY pgrst, 'reload schema';
