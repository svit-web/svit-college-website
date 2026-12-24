-- Enforce uniqueness on (department_id, muster_number) for active
-- (non-deleted, non-archived) staff and assignments, instead of any global
-- uniqueness constraint on staff_profiles.muster_number.

ALTER TABLE public.staff_profiles
  DROP CONSTRAINT IF EXISTS staff_profiles_muster_number_key;
DROP INDEX IF EXISTS public.staff_profiles_muster_number_key;
DROP INDEX IF EXISTS public.staff_profiles_muster_number_idx;

CREATE OR REPLACE FUNCTION public.check_muster_number_unique_per_department()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_muster integer;
  v_staff_name text;
  v_dept_label text;
BEGIN
  IF TG_TABLE_NAME = 'staff_profiles' THEN
    IF NEW.muster_number IS NULL OR NEW.deleted_at IS NOT NULL OR NEW.status = 'archived' THEN
      RETURN NEW;
    END IF;

    SELECT
      TRIM(CONCAT(sp.first_name, ' ', sp.last_name)),
      COALESCE(d.code, d.name, 'unknown department')
    INTO v_staff_name, v_dept_label
    FROM public.staff_department_assignments my_sda
    JOIN public.staff_department_assignments other_sda
      ON other_sda.department_id = my_sda.department_id
     AND other_sda.staff_id <> NEW.id
     AND other_sda.deleted_at IS NULL
     AND other_sda.status <> 'archived'
    JOIN public.staff_profiles sp
      ON sp.id = other_sda.staff_id
     AND sp.deleted_at IS NULL
     AND sp.status <> 'archived'
     AND sp.muster_number = NEW.muster_number
    LEFT JOIN public.departments d
      ON d.id = my_sda.department_id
    WHERE my_sda.staff_id = NEW.id
      AND my_sda.deleted_at IS NULL
      AND my_sda.status <> 'archived'
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Muster number % is already assigned to % in %',
        NEW.muster_number, v_staff_name, v_dept_label
        USING ERRCODE = '23505';
    END IF;

    RETURN NEW;
  END IF;

  -- TG_TABLE_NAME = 'staff_department_assignments'
  IF NEW.deleted_at IS NOT NULL OR NEW.status = 'archived' THEN
    RETURN NEW;
  END IF;

  SELECT sp.muster_number
  INTO v_muster
  FROM public.staff_profiles sp
  WHERE sp.id = NEW.staff_id
    AND sp.deleted_at IS NULL
    AND sp.status <> 'archived'
    AND sp.muster_number IS NOT NULL;

  IF v_muster IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT
    TRIM(CONCAT(other_sp.first_name, ' ', other_sp.last_name)),
    COALESCE(d.code, d.name, 'unknown department')
  INTO v_staff_name, v_dept_label
  FROM public.staff_department_assignments other_sda
  JOIN public.staff_profiles other_sp
    ON other_sp.id = other_sda.staff_id
   AND other_sp.deleted_at IS NULL
   AND other_sp.status <> 'archived'
   AND other_sp.muster_number = v_muster
  LEFT JOIN public.departments d
    ON d.id = NEW.department_id
  WHERE other_sda.department_id = NEW.department_id
    AND other_sda.staff_id <> NEW.staff_id
    AND other_sda.deleted_at IS NULL
    AND other_sda.status <> 'archived'
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'Muster number % is already assigned to % in %',
      v_muster, v_staff_name, v_dept_label
      USING ERRCODE = '23505';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_staff_profiles_muster_unique ON public.staff_profiles;
CREATE TRIGGER trg_staff_profiles_muster_unique
  BEFORE INSERT OR UPDATE OF muster_number, status, deleted_at
  ON public.staff_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.check_muster_number_unique_per_department();

DROP TRIGGER IF EXISTS trg_staff_assignments_muster_unique ON public.staff_department_assignments;
CREATE TRIGGER trg_staff_assignments_muster_unique
  BEFORE INSERT OR UPDATE OF department_id, staff_id, status, deleted_at
  ON public.staff_department_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.check_muster_number_unique_per_department();

NOTIFY pgrst, 'reload schema';
