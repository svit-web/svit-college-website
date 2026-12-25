-- Employee codes and emails are unique among staff who are not in the trash.
--
-- Before: both unique indexes also counted trashed profiles, so a deleted
-- person's code/email could never be used again and the admin panel only said
-- "already used" without naming who held it.
--
-- After:
--   * A trashed profile no longer blocks its code or email.
--   * Creating, editing or restoring a profile whose code/email belongs to
--     another live profile fails with a message that names that person.
--   * Blank codes/emails are stored as NULL, so two blanks never clash.
--   * Comparison ignores letter case.
--   * find_staff_identity_matches() lets the admin panel offer to restore a
--     trashed profile instead of creating the same person twice.
-- No profile is deleted, restored or merged here.

-- 1. Blank values become NULL.
UPDATE public.staff_profiles SET employee_code = NULL WHERE btrim(employee_code) = '';
UPDATE public.staff_profiles SET email = NULL WHERE btrim(email) = '';

-- 2. Uniqueness among live profiles only. The new indexes are created before the
--    old ones go, so there is never a moment without protection.
CREATE UNIQUE INDEX IF NOT EXISTS staff_profiles_active_employee_code_key
  ON public.staff_profiles (lower(employee_code))
  WHERE deleted_at IS NULL AND employee_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS staff_profiles_active_email_key
  ON public.staff_profiles (lower(email))
  WHERE deleted_at IS NULL AND email IS NOT NULL;

ALTER TABLE public.staff_profiles DROP CONSTRAINT IF EXISTS staff_profiles_email_key;
DROP INDEX IF EXISTS public.idx_staff_employee_code;

-- The public staff page looks people up by exact code.
CREATE INDEX IF NOT EXISTS staff_profiles_employee_code_idx
  ON public.staff_profiles (employee_code);

-- 3. Readable errors for every write path (form, CSV import, trash restore).
--    The indexes above stay as the guarantee when two people save at once.
CREATE OR REPLACE FUNCTION public.staff_profiles_check_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_holder text;
BEGIN
  NEW.employee_code := nullif(btrim(NEW.employee_code), '');
  NEW.email := nullif(btrim(NEW.email), '');

  IF NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.employee_code IS NOT NULL THEN
    SELECT concat_ws(' ', nullif(btrim(sp.title), ''), sp.first_name, sp.last_name)
    INTO v_holder
    FROM public.staff_profiles sp
    WHERE sp.id <> NEW.id
      AND sp.deleted_at IS NULL
      AND lower(sp.employee_code) = lower(NEW.employee_code)
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Employee code % already belongs to %.', NEW.employee_code, v_holder
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  IF NEW.email IS NOT NULL THEN
    SELECT concat_ws(' ', nullif(btrim(sp.title), ''), sp.first_name, sp.last_name)
    INTO v_holder
    FROM public.staff_profiles sp
    WHERE sp.id <> NEW.id
      AND sp.deleted_at IS NULL
      AND lower(sp.email) = lower(NEW.email)
    LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION 'Email % already belongs to %.', NEW.email, v_holder
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.staff_profiles_check_identity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS staff_profiles_check_identity ON public.staff_profiles;
CREATE TRIGGER staff_profiles_check_identity
  BEFORE INSERT OR UPDATE OF employee_code, email, deleted_at
  ON public.staff_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.staff_profiles_check_identity();

-- 4. Who already has this code or email, trashed profiles included. Live
--    profiles come first because they are the ones that block a save.
CREATE OR REPLACE FUNCTION public.find_staff_identity_matches(
  p_employee_code text,
  p_email text
)
RETURNS TABLE (
  id uuid,
  full_name text,
  employee_code text,
  email text,
  matches_code boolean,
  matches_email boolean,
  is_trashed boolean,
  has_department boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT m.id, m.full_name, m.employee_code, m.email,
         m.matches_code, m.matches_email, m.is_trashed, m.has_department
  FROM (
    SELECT sp.id,
           concat_ws(' ', nullif(btrim(sp.title), ''), sp.first_name, sp.last_name) AS full_name,
           sp.employee_code,
           sp.email,
           coalesce(lower(sp.employee_code) = lower(nullif(btrim(p_employee_code), '')), false)
             AS matches_code,
           coalesce(lower(sp.email) = lower(nullif(btrim(p_email), '')), false) AS matches_email,
           sp.deleted_at IS NOT NULL AS is_trashed,
           EXISTS (
             SELECT 1 FROM public.staff_department_assignments sda
             WHERE sda.staff_id = sp.id AND sda.deleted_at IS NULL
           ) AS has_department,
           sp.deleted_at
    FROM public.staff_profiles sp
  ) m
  WHERE (m.matches_code OR m.matches_email)
    AND EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.status = 'published'
        AND ur.deleted_at IS NULL
    )
  ORDER BY m.is_trashed, m.deleted_at DESC;
$$;

REVOKE ALL ON FUNCTION public.find_staff_identity_matches(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_staff_identity_matches(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
