-- 1) Restore public.sports album permissions in can_write_entry_album()
--    (fixes "new row violates row-level security policy for table gallery_media"
--    when sports_secretary uploads photos on /admin/sports).
-- 2) Grant sports_secretary ('sports' section) + dedicated 'nss_ncc' section
--    permissions to manage NSS/NCC activities (/admin/nss-ncc, center_programs,
--    center_members, centers where slug = 'nss-ncc', and linked/sports events
--    & achievements).

-- A. Seed optional dedicated 'nss_ncc' section in admin_sections
INSERT INTO public.admin_sections (code, name)
VALUES ('nss_ncc', 'NSS / NCC')
ON CONFLICT (code) DO NOTHING;

-- B. Helper for resolving NSS/NCC center id reliably under SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.nss_ncc_center_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id
    FROM public.centers c
   WHERE c.slug = 'nss-ncc'
     AND c.deleted_at IS NULL
   LIMIT 1;
$$;

-- C. Update public.centers RLS so 'sports' / 'nss_ncc' editors can read & update NSS/NCC
DROP POLICY IF EXISTS "Scoped read centers" ON public.centers;
CREATE POLICY "Scoped read centers" ON public.centers
  FOR SELECT TO authenticated
  USING (
    public.can_write_scoped_record(
      (SELECT trust_id FROM public.institutes WHERE id = centers.institute_id),
      institute_id, college_id, NULL::uuid
    )
    OR public.can_write_section('campus_life', institute_id, college_id, NULL::uuid)
    OR (
      slug = 'nss-ncc'
      AND (
        public.can_write_section('sports', institute_id, college_id, NULL::uuid)
        OR public.can_write_section('nss_ncc', institute_id, college_id, NULL::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "Scoped insert centers" ON public.centers;
CREATE POLICY "Scoped insert centers" ON public.centers
  FOR INSERT TO authenticated
  WITH CHECK (
    public.can_write_scoped_record(
      (SELECT trust_id FROM public.institutes WHERE id = centers.institute_id),
      institute_id, college_id, NULL::uuid
    )
    OR public.can_write_section('campus_life', institute_id, college_id, NULL::uuid)
  );

DROP POLICY IF EXISTS "Scoped update centers" ON public.centers;
CREATE POLICY "Scoped update centers" ON public.centers
  FOR UPDATE TO authenticated
  USING (
    public.can_write_scoped_record(
      (SELECT trust_id FROM public.institutes WHERE id = centers.institute_id),
      institute_id, college_id, NULL::uuid
    )
    OR public.can_write_section('campus_life', institute_id, college_id, NULL::uuid)
    OR (
      slug = 'nss-ncc'
      AND (
        public.can_write_section('sports', institute_id, college_id, NULL::uuid)
        OR public.can_write_section('nss_ncc', institute_id, college_id, NULL::uuid)
      )
    )
  )
  WITH CHECK (
    public.can_write_scoped_record(
      (SELECT trust_id FROM public.institutes WHERE id = centers.institute_id),
      institute_id, college_id, NULL::uuid
    )
    OR public.can_write_section('campus_life', institute_id, college_id, NULL::uuid)
    OR (
      slug = 'nss-ncc'
      AND (
        public.can_write_section('sports', institute_id, college_id, NULL::uuid)
        OR public.can_write_section('nss_ncc', institute_id, college_id, NULL::uuid)
      )
    )
  );

DROP POLICY IF EXISTS "Scoped delete centers" ON public.centers;
CREATE POLICY "Scoped delete centers" ON public.centers
  FOR DELETE TO authenticated
  USING (
    public.can_write_scoped_record(
      (SELECT trust_id FROM public.institutes WHERE id = centers.institute_id),
      institute_id, college_id, NULL::uuid
    )
    OR public.can_write_section('campus_life', institute_id, college_id, NULL::uuid)
  );

-- D. Update can_write_center(p_center_id): unlocks center_programs & center_members for NSS/NCC
CREATE OR REPLACE FUNCTION public.can_write_center(p_center_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.centers c
    WHERE c.id = p_center_id
      AND (
        public.can_write_scoped_record(
          (SELECT i.trust_id FROM public.institutes i WHERE i.id = c.institute_id),
          c.institute_id, c.college_id, NULL::uuid
        )
        OR public.can_write_section('campus_life', c.institute_id, c.college_id, NULL::uuid)
        OR (
          c.slug = 'nss-ncc'
          AND (
            public.can_write_section('sports', c.institute_id, c.college_id, NULL::uuid)
            OR public.can_write_section('nss_ncc', c.institute_id, c.college_id, NULL::uuid)
          )
        )
      )
  );
$$;

-- E. Update public.events policies: admit sports (event_type = 'sports') & NSS/NCC center events
DROP POLICY IF EXISTS "Global insert events" ON public.events;
CREATE POLICY "Global insert events" ON public.events
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_global_admin()
    OR public.can_write_section('news_events')
    OR public.can_write_section('campus_life')
    OR (public.can_write_section('sports') AND event_type = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

DROP POLICY IF EXISTS "Global update events" ON public.events;
CREATE POLICY "Global update events" ON public.events
  FOR UPDATE TO authenticated
  USING (
    public.is_global_admin()
    OR public.can_write_section('news_events')
    OR public.can_write_section('campus_life')
    OR (public.can_write_section('sports') AND event_type = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  )
  WITH CHECK (
    public.is_global_admin()
    OR public.can_write_section('news_events')
    OR public.can_write_section('campus_life')
    OR (public.can_write_section('sports') AND event_type = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

DROP POLICY IF EXISTS "Global delete events" ON public.events;
CREATE POLICY "Global delete events" ON public.events
  FOR DELETE TO authenticated
  USING (
    public.is_global_admin()
    OR public.can_write_section('news_events')
    OR public.can_write_section('campus_life')
    OR (public.can_write_section('sports') AND event_type = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

-- F. Update public.achievements policies: keep sports category rule + add NSS/NCC center achievements
DROP POLICY IF EXISTS "Global insert achievements" ON public.achievements;
CREATE POLICY "Global insert achievements" ON public.achievements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_global_admin()
    OR public.can_write_section('campus_life')
    OR public.can_write_scoped_record(NULL::uuid, NULL::uuid, college_id, department_id)
    OR (public.can_write_section('sports') AND category = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

DROP POLICY IF EXISTS "Global update achievements" ON public.achievements;
CREATE POLICY "Global update achievements" ON public.achievements
  FOR UPDATE TO authenticated
  USING (
    public.is_global_admin()
    OR public.can_write_section('campus_life')
    OR public.can_write_scoped_record(NULL::uuid, NULL::uuid, college_id, department_id)
    OR (public.can_write_section('sports') AND category = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  )
  WITH CHECK (
    public.is_global_admin()
    OR public.can_write_section('campus_life')
    OR public.can_write_scoped_record(NULL::uuid, NULL::uuid, college_id, department_id)
    OR (public.can_write_section('sports') AND category = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

DROP POLICY IF EXISTS "Global delete achievements" ON public.achievements;
CREATE POLICY "Global delete achievements" ON public.achievements
  FOR DELETE TO authenticated
  USING (
    public.is_global_admin()
    OR public.can_write_section('campus_life')
    OR public.can_write_scoped_record(NULL::uuid, NULL::uuid, college_id, department_id)
    OR (public.can_write_section('sports') AND category = 'sports')
    OR (
      center_id IS NOT NULL
      AND center_id = public.nss_ncc_center_id()
      AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
    )
  );

-- G. Restore sports branch + add NSS/NCC & sports events branches in can_write_entry_album()
CREATE OR REPLACE FUNCTION public.can_write_entry_album(target_album_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT target_album_id IS NOT NULL AND (
    public.is_global_admin()
    OR public.can_write_section('campus_life')
    OR EXISTS (
      SELECT 1
      FROM public.facilities f
      LEFT JOIN public.departments d ON d.id = f.department_id
      WHERE f.album_id = target_album_id
        AND (
          public.can_write_scoped_record(NULL::uuid, f.institute_id, d.college_id, f.department_id)
          OR (
            f.admin_section_id IS NOT NULL
            AND public.can_write_section(
              (SELECT s.code FROM public.admin_sections s WHERE s.id = f.admin_section_id)
            )
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.centers c
      WHERE c.album_id = target_album_id
        AND (
          public.can_write_scoped_record(NULL::uuid, c.institute_id, c.college_id, NULL::uuid)
          OR public.can_write_section('campus_life', c.institute_id, c.college_id, NULL::uuid)
          OR (
            c.slug = 'nss-ncc'
            AND (
              public.can_write_section('sports', c.institute_id, c.college_id, NULL::uuid)
              OR public.can_write_section('nss_ncc', c.institute_id, c.college_id, NULL::uuid)
            )
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.sports sp
      WHERE sp.album_id = target_album_id
        AND public.can_write_section('sports')
    )
    OR EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.album_id = target_album_id
        AND (
          public.can_write_section('news_events')
          OR public.can_write_section('campus_life')
          OR public.can_write_scoped_record(NULL::uuid, NULL::uuid, e.college_id, e.department_id)
          OR (public.can_write_section('sports') AND e.event_type = 'sports')
          OR (
            e.center_id IS NOT NULL
            AND e.center_id = public.nss_ncc_center_id()
            AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.album_id = target_album_id
        AND public.can_write_section('news_events')
    )
    OR EXISTS (
      SELECT 1 FROM public.achievements a
      WHERE a.album_id = target_album_id
        AND (
          public.can_write_scoped_record(NULL::uuid, NULL::uuid, a.college_id, a.department_id)
          OR (public.can_write_section('sports') AND a.category = 'sports')
          OR (
            a.center_id IS NOT NULL
            AND a.center_id = public.nss_ncc_center_id()
            AND (public.can_write_section('sports') OR public.can_write_section('nss_ncc'))
          )
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.student_clubs sc
      LEFT JOIN public.departments d ON d.id = sc.department_id
      WHERE sc.album_id = target_album_id
        AND public.can_write_scoped_record(NULL::uuid, NULL::uuid, d.college_id, sc.department_id)
    )
  );
$$;

COMMENT ON FUNCTION public.can_write_entry_album(uuid) IS
  'True if the current user may write the given Entry album: global admin, campus_life editor, sports section editor on sports/events(sports)/achievements(sports)/nss-ncc rows, nss_ncc section editor on nss-ncc rows, or someone who can write the owning Entry row.';
