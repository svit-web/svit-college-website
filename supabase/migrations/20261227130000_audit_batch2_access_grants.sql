-- Audit batch 2, package E: #29, #32.

-- #29. The unique rules never fired, because they compare empty scope columns as different.
-- Keep the oldest live copy of each grant and archive the others. Nobody loses access.
UPDATE public.user_roles ur
SET status = 'archived', deleted_at = now()
WHERE ur.status = 'published' AND ur.deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.user_roles k
    WHERE k.status = 'published' AND k.deleted_at IS NULL
      AND (k.user_id, k.role_id, k.scope_type) = (ur.user_id, ur.role_id, ur.scope_type)
      AND (k.trust_id, k.institute_id, k.college_id, k.department_id)
          IS NOT DISTINCT FROM (ur.trust_id, ur.institute_id, ur.college_id, ur.department_id)
      AND (k.created_at, k.id) < (ur.created_at, ur.id));

UPDATE public.user_section_grants ug
SET status = 'archived', deleted_at = now()
WHERE ug.status = 'published' AND ug.deleted_at IS NULL
  AND EXISTS (
    SELECT 1 FROM public.user_section_grants k
    WHERE k.status = 'published' AND k.deleted_at IS NULL
      AND (k.user_id, k.section_id, k.scope_type) = (ug.user_id, ug.section_id, ug.scope_type)
      AND (k.trust_id, k.institute_id, k.college_id, k.department_id)
          IS NOT DISTINCT FROM (ug.trust_id, ug.institute_id, ug.college_id, ug.department_id)
      AND (k.created_at, k.id) < (ug.created_at, ug.id));

ALTER TABLE public.user_roles DROP CONSTRAINT unique_user_role_scope;
CREATE UNIQUE INDEX user_roles_live_grant_key ON public.user_roles
  (user_id, role_id, scope_type, trust_id, institute_id, college_id, department_id)
  NULLS NOT DISTINCT WHERE status = 'published' AND deleted_at IS NULL;

ALTER TABLE public.user_section_grants DROP CONSTRAINT unique_user_section_scope;
CREATE UNIQUE INDEX user_section_grants_live_grant_key ON public.user_section_grants
  (user_id, section_id, scope_type, trust_id, institute_id, college_id, department_id)
  NULLS NOT DISTINCT WHERE status = 'published' AND deleted_at IS NULL;

-- #32. A News & Events grant limited to a college or department matched nothing, because the
-- policies did not say which department the row belongs to. Global and institute grants behave
-- as before.
CREATE OR REPLACE FUNCTION public.can_write_news(p_college_id uuid, p_department_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT public.can_write_section(
    'news_events',
    NULL::uuid,
    coalesce(p_college_id,
             (SELECT d.college_id FROM public.departments d WHERE d.id = p_department_id)),
    p_department_id);
$$;

ALTER POLICY "Global insert posts" ON public.posts
  WITH CHECK (is_global_admin() OR can_write_news(college_id, department_id));
ALTER POLICY "Global update posts" ON public.posts
  USING (is_global_admin() OR can_write_news(college_id, department_id))
  WITH CHECK (is_global_admin() OR can_write_news(college_id, department_id));
ALTER POLICY "Global delete posts" ON public.posts
  USING (is_global_admin() OR can_write_news(college_id, department_id));

-- Events: the news_events part moves to its own policies. Policies are combined with OR, so
-- the existing ones (which also carry campus life, sports and NSS/NCC) stay untouched.
CREATE POLICY "News section insert events" ON public.events FOR INSERT TO authenticated
  WITH CHECK (can_write_news(college_id, department_id));
CREATE POLICY "News section update events" ON public.events FOR UPDATE TO authenticated
  USING (can_write_news(college_id, department_id))
  WITH CHECK (can_write_news(college_id, department_id));
CREATE POLICY "News section delete events" ON public.events FOR DELETE TO authenticated
  USING (can_write_news(college_id, department_id));

-- Photos of those posts and events.
DO $$
DECLARE
  v_def text := pg_get_functiondef('public.can_write_entry_album(uuid)'::regprocedure);
  v_new text;
BEGIN
  v_new := regexp_replace(v_def,
    '(FROM public\.events e.*?)public\.can_write_section\(''news_events''\)',
    '\1public.can_write_news(e.college_id, e.department_id)');
  v_new := regexp_replace(v_new,
    '(FROM public\.posts p.*?)public\.can_write_section\(''news_events''\)',
    '\1public.can_write_news(p.college_id, p.department_id)');
  IF v_new = v_def OR v_new LIKE '%can_write_section(''news_events'')%' THEN
    RAISE EXCEPTION 'can_write_entry_album() is not what this migration expects';
  END IF;
  EXECUTE v_new;
END;
$$;

NOTIFY pgrst, 'reload schema';
