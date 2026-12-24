-- Backfill pages.metadata.history.milestones[].title from the existing
-- HistoryTimeline kindOf() rules, only where title is missing or blank.
-- Preserves milestone order and never overwrites an existing non-empty title.

UPDATE public.pages
SET metadata = jsonb_set(
  metadata,
  '{history,milestones}',
  (
    SELECT jsonb_agg(
      CASE
        WHEN NULLIF(btrim(COALESCE(m->>'title', '')), '') IS NOT NULL THEN m
        ELSE m || jsonb_build_object(
          'title',
          CASE
            WHEN COALESCE(m->>'milestone', '') ~* '\y(establish|founded|inaugurat)' THEN 'Founded'
            WHEN COALESCE(m->>'milestone', '') ~* '\y(NBA|NAAC)\y|accredit' THEN 'Accreditation'
            WHEN COALESCE(m->>'milestone', '') ~* 'aeronautic|aerospace' THEN 'New programme'
            WHEN COALESCE(m->>'milestone', '') ~* '\yM\.?E\.?\y|\yM\.?Tech\y|\yPh\.?D\y|post-?graduate' THEN 'Postgraduate'
            WHEN COALESCE(m->>'milestone', '') ~* 'vocational|diploma' THEN 'Diploma & vocational'
            WHEN COALESCE(m->>'milestone', '') ~* '\yBBA\y|\yMBA\y|management' THEN 'Management'
            WHEN COALESCE(m->>'milestone', '') ~* 'instrumentation' THEN 'New programme'
            WHEN COALESCE(m->>'milestone', '') ~* 'electronics' THEN 'New programme'
            WHEN COALESCE(m->>'milestone', '') ~* 'computer|information technology|\yIT\y|\yMCA\y' THEN 'New programme'
            ELSE 'Milestone'
          END
        )
      END
      ORDER BY ord
    )
    FROM jsonb_array_elements(metadata->'history'->'milestones') WITH ORDINALITY AS t(m, ord)
  ),
  true
)
WHERE slug = 'about'
  AND jsonb_typeof(metadata->'history'->'milestones') = 'array';
