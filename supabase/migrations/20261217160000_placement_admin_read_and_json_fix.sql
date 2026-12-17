-- T&P Hub: let admins read draft placed students, and keep the overview's
-- JSON settings as JSON.
--
-- 1. placed_students had one SELECT policy (status = 'published', all roles),
--    so the hub editor, which asks for published + draft, never received the
--    497 drafts. They could not be edited, and the save's end-of-run sweep
--    could not see them either (which is the only reason they survived). This
--    adds a read policy for the same users who may already write the table.
--    The hub now loads drafts with the admin's session, so they are in the
--    payload and the sweep behaves as intended.
--
-- 2. 20261008120000 re-created save_placement_content with
--    p_cell->>'sectionConfig' / ->>'graphicalData', which stores both as JSON
--    strings. The public page reads them as an object and an array, so the
--    next hub save would have reset the section toggles and broken the trend
--    chart. Back to ->, as in 20261003140041.

DROP POLICY IF EXISTS "Admins read placed_students" ON public.placed_students;
CREATE POLICY "Admins read placed_students" ON public.placed_students
  FOR SELECT TO authenticated
  USING (is_global_admin() OR can_write_section('placement'::text));

CREATE OR REPLACE FUNCTION public.save_placement_content(p_cell jsonb, p_students jsonb, p_recruiters jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_student jsonb;
  v_recruiter jsonb;
  v_college_id uuid;
  v_kept_student_ids uuid[] := ARRAY[]::uuid[];
  v_kept_recruiter_ids uuid[] := ARRAY[]::uuid[];
  v_index int;
  v_now timestamptz := clock_timestamp();
  v_uid uuid := auth.uid();
BEGIN
  -- 1 ── overview row: hero, about, officer, and everything JSON-shaped
  INSERT INTO public.placement_cells (
    college_code, hero_title, hero_subtitle, about_text,
    officer_name, officer_designation, officer_phone, officer_email, officer_photo_url,
    status, metadata, created_by, updated_by
  ) VALUES (
    'overview',
    p_cell->>'heroTitle',
    p_cell->>'heroSubtitle',
    p_cell->>'aboutText',
    p_cell->'officer'->>'name',
    p_cell->'officer'->>'designation',
    p_cell->'officer'->>'phone',
    p_cell->'officer'->>'email',
    p_cell->'officer'->>'photo',
    'published',
    jsonb_build_object(
      'highestPackage', p_cell->>'highestPackage',
      'averagePackage', p_cell->>'averagePackage',
      'sectionConfig', p_cell->'sectionConfig',
      'graphicalData', p_cell->'graphicalData'
    ),
    v_uid,
    v_uid
  )
  ON CONFLICT (college_code) DO UPDATE SET
    hero_title = EXCLUDED.hero_title,
    hero_subtitle = EXCLUDED.hero_subtitle,
    about_text = EXCLUDED.about_text,
    officer_name = EXCLUDED.officer_name,
    officer_designation = EXCLUDED.officer_designation,
    officer_phone = EXCLUDED.officer_phone,
    officer_email = EXCLUDED.officer_email,
    officer_photo_url = EXCLUDED.officer_photo_url,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_by = v_uid;

  -- 2 ── placed_students: update existing, insert new, soft-delete removed
  FOR v_student IN SELECT * FROM jsonb_array_elements(p_students)
  LOOP
    SELECT id INTO v_college_id FROM public.colleges
      WHERE slug = (v_student->>'collegeId') AND deleted_at IS NULL;
    IF v_college_id IS NULL THEN
      RAISE EXCEPTION '"%" is tagged to an unknown college (%)',
        v_student->>'studentName', COALESCE(v_student->>'collegeId', 'none');
    END IF;

    IF (v_student->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      UPDATE public.placed_students SET
        college_id = v_college_id,
        student_name = v_student->>'studentName',
        company_name = v_student->>'companyName',
        batch_year = NULLIF(v_student->>'batchYear', ''),
        photo_url = v_student->>'photo',
        status = CASE WHEN v_student->>'status' IN ('draft', 'archived')
                      THEN v_student->>'status' ELSE 'published' END
      WHERE id = (v_student->>'id')::uuid;
      v_kept_student_ids := v_kept_student_ids || (v_student->>'id')::uuid;
    ELSE
      INSERT INTO public.placed_students (college_id, student_name, company_name, batch_year, photo_url, status)
      VALUES (
        v_college_id, v_student->>'studentName', v_student->>'companyName',
        NULLIF(v_student->>'batchYear', ''), v_student->>'photo',
        CASE WHEN v_student->>'status' IN ('draft', 'archived')
             THEN v_student->>'status' ELSE 'published' END
      )
      RETURNING id INTO v_college_id; -- reuse var; value unused below
    END IF;
  END LOOP;

  -- Only sweep rows the hub could have loaded (draft/published): an
  -- archived-not-deleted row made outside the hub is none of the hub's
  -- business and must survive a hub save.
  UPDATE public.placed_students
    SET deleted_at = v_now, deleted_by = v_uid
    WHERE deleted_at IS NULL
      AND status IN ('draft', 'published')
      AND NOT (id = ANY(v_kept_student_ids));

  -- 3 ── recruiters: same update / insert / soft-delete cycle, index = sort_order
  v_index := 0;
  FOR v_recruiter IN SELECT * FROM jsonb_array_elements(p_recruiters)
  LOOP
    IF (v_recruiter->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      UPDATE public.recruiters SET
        company_name = v_recruiter->>'companyName',
        logo_url = v_recruiter->>'logo',
        sort_order = v_index,
        status = 'published',
        updated_by = v_uid
      WHERE id = (v_recruiter->>'id')::uuid;
      v_kept_recruiter_ids := v_kept_recruiter_ids || (v_recruiter->>'id')::uuid;
    ELSE
      INSERT INTO public.recruiters (company_name, logo_url, sort_order, status, created_by, updated_by)
      VALUES (v_recruiter->>'companyName', v_recruiter->>'logo', v_index, 'published', v_uid, v_uid);
    END IF;
    v_index := v_index + 1;
  END LOOP;

  -- Published-only for recruiters: the hub never loads drafts, so a row
  -- drafted via /admin/recruiters must not be swept just because the hub
  -- didn't send it.
  UPDATE public.recruiters
    SET deleted_at = v_now, deleted_by = v_uid
    WHERE deleted_at IS NULL
      AND status = 'published'
      AND NOT (id = ANY(v_kept_recruiter_ids));
END;
$function$;
