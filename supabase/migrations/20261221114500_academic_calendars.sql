-- College- and Course-wise dynamic Academic Calendar PDFs with strict
-- scope-aware RBAC (global / trust / institute / college / department +
-- 'academic_calendars' section grants).

-- 1. Table
CREATE TABLE IF NOT EXISTS public.academic_calendars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id uuid NOT NULL REFERENCES public.colleges(id),
  course_id uuid NULL REFERENCES public.courses(id),
  title text NOT NULL,
  academic_year text NOT NULL,
  term text NULL,
  effective_from date NULL,
  pdf_url text NOT NULL,
  file_name text NULL,
  file_size integer NULL,
  is_latest boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  status public.content_status NOT NULL DEFAULT 'published'::public.content_status,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  created_by uuid NULL,
  updated_by uuid NULL,
  deleted_at timestamptz NULL,
  deleted_by uuid NULL
);

COMMENT ON TABLE public.academic_calendars IS
  'College-wise (course_id IS NULL) and course-wise (course_id IS NOT NULL) academic calendar PDFs.';

-- 2. Indexes
CREATE INDEX IF NOT EXISTS academic_calendars_college_course_idx
  ON public.academic_calendars (college_id, course_id, is_latest DESC, academic_year DESC)
  WHERE deleted_at IS NULL;

-- Guarantee at most one published "latest" calendar per (college_id, course_id)
CREATE UNIQUE INDEX IF NOT EXISTS academic_calendars_one_latest_idx
  ON public.academic_calendars (
    college_id,
    COALESCE(course_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE is_latest = true AND status = 'published' AND deleted_at IS NULL;

-- 3. Trigger: validate college <-> course match & maintain single is_latest row
CREATE OR REPLACE FUNCTION public.academic_calendars_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_course_dept_id uuid;
  v_course_college_id uuid;
BEGIN
  NEW.title := btrim(NEW.title);
  NEW.academic_year := btrim(NEW.academic_year);
  IF NEW.term IS NOT NULL THEN
    NEW.term := NULLIF(btrim(NEW.term), '');
  END IF;

  -- If a course is selected, verify its department belongs to NEW.college_id
  IF NEW.course_id IS NOT NULL THEN
    SELECT c.department_id
      INTO v_course_dept_id
      FROM public.courses c
     WHERE c.id = NEW.course_id
       AND c.deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected course does not exist or is deleted';
    END IF;

    IF v_course_dept_id IS NOT NULL THEN
      SELECT d.college_id
        INTO v_course_college_id
        FROM public.departments d
       WHERE d.id = v_course_dept_id;

      IF v_course_college_id IS DISTINCT FROM NEW.college_id THEN
        RAISE EXCEPTION 'Selected course does not belong to the selected college';
      END IF;
    END IF;
  END IF;

  -- Automatically demote any previous published is_latest sibling for the same (college_id, course_id)
  IF NEW.is_latest = true AND NEW.status = 'published' AND NEW.deleted_at IS NULL THEN
    UPDATE public.academic_calendars
       SET is_latest = false,
           updated_at = timezone('utc'::text, now())
     WHERE id IS DISTINCT FROM NEW.id
       AND college_id = NEW.college_id
       AND course_id IS NOT DISTINCT FROM NEW.course_id
       AND is_latest = true
       AND status = 'published'
       AND deleted_at IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS academic_calendars_before_write ON public.academic_calendars;
CREATE TRIGGER academic_calendars_before_write
  BEFORE INSERT OR UPDATE ON public.academic_calendars
  FOR EACH ROW
  EXECUTE FUNCTION public.academic_calendars_before_write();

DROP TRIGGER IF EXISTS update_academic_calendars_modtime ON public.academic_calendars;
CREATE TRIGGER update_academic_calendars_modtime
  BEFORE UPDATE ON public.academic_calendars
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Seed section permission code for User Management section grants
INSERT INTO public.admin_sections (code, name)
VALUES ('academic_calendars', 'Academic Calendars')
ON CONFLICT (code) DO NOTHING;

-- 5. Scope & Section permission helper for RLS
CREATE OR REPLACE FUNCTION public.can_write_academic_calendar(
  p_college_id uuid,
  p_course_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    public.can_write_scoped_record(
      (
        SELECT i.trust_id
          FROM public.colleges c
          JOIN public.institutes i ON i.id = c.institute_id
         WHERE c.id = p_college_id
      ),
      (
        SELECT c.institute_id
          FROM public.colleges c
         WHERE c.id = p_college_id
      ),
      p_college_id,
      (
        SELECT crs.department_id
          FROM public.courses crs
         WHERE crs.id = p_course_id
      )
    )
    OR public.can_write_section(
      'academic_calendars',
      (
        SELECT c.institute_id
          FROM public.colleges c
         WHERE c.id = p_college_id
      ),
      p_college_id,
      (
        SELECT crs.department_id
          FROM public.courses crs
         WHERE crs.id = p_course_id
      )
    );
$$;

-- 6. Row Level Security
ALTER TABLE public.academic_calendars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read published academic_calendars" ON public.academic_calendars;
CREATE POLICY "Public read published academic_calendars"
  ON public.academic_calendars
  FOR SELECT
  TO anon
  USING (status = 'published' AND deleted_at IS NULL);

DROP POLICY IF EXISTS "Authenticated read academic_calendars" ON public.academic_calendars;
CREATE POLICY "Authenticated read academic_calendars"
  ON public.academic_calendars
  FOR SELECT
  TO authenticated
  USING (
    (status = 'published' AND deleted_at IS NULL)
    OR public.can_write_academic_calendar(college_id, course_id)
  );

DROP POLICY IF EXISTS "Scoped insert academic_calendars" ON public.academic_calendars;
CREATE POLICY "Scoped insert academic_calendars"
  ON public.academic_calendars
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_write_academic_calendar(college_id, course_id));

DROP POLICY IF EXISTS "Scoped update academic_calendars" ON public.academic_calendars;
CREATE POLICY "Scoped update academic_calendars"
  ON public.academic_calendars
  FOR UPDATE
  TO authenticated
  USING (public.can_write_academic_calendar(college_id, course_id))
  WITH CHECK (public.can_write_academic_calendar(college_id, course_id));

DROP POLICY IF EXISTS "Scoped delete academic_calendars" ON public.academic_calendars;
CREATE POLICY "Scoped delete academic_calendars"
  ON public.academic_calendars
  FOR DELETE
  TO authenticated
  USING (public.can_write_academic_calendar(college_id, course_id));

-- 7. Add "Academic Calendar" link to Main Navigation -> Academics submenu (idempotent)
WITH academics_parent AS (
  SELECT mi.menu_id, mi.id AS parent_id
    FROM public.menu_items mi
    JOIN public.menus m ON m.id = mi.menu_id
   WHERE m.code = 'main_navigation'
     AND mi.parent_id IS NULL
     AND mi.title = 'Academics'
     AND mi.deleted_at IS NULL
   LIMIT 1
)
INSERT INTO public.menu_items (menu_id, parent_id, title, url, link_type, menu_type, sort_order, status)
SELECT ap.menu_id, ap.parent_id, 'Academic Calendar', '/academic-calendar', 'external', 'simple', 5, 'published'
  FROM academics_parent ap
 WHERE NOT EXISTS (
   SELECT 1
     FROM public.menu_items existing
    WHERE existing.menu_id = ap.menu_id
      AND existing.parent_id = ap.parent_id
      AND existing.url = '/academic-calendar'
      AND existing.deleted_at IS NULL
 );
