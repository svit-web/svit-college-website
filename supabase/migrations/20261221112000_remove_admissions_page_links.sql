-- Archive any remaining menu links to /admissions or /admissions/inquiry
-- and point homepage / popup links targeting /admissions* to /courses.
-- Leaves /admissions/intake-fees and /admissions/scholarships untouched.

UPDATE public.menu_items
SET
  status = 'archived',
  deleted_at = COALESCE(deleted_at, timezone('utc'::text, now()))
WHERE url IN ('/admissions', '/admissions/inquiry')
  AND deleted_at IS NULL;

UPDATE public.homepage_items
SET link_href = '/courses'
WHERE link_href IN ('/admissions', '/admissions/inquiry')
  AND deleted_at IS NULL;

UPDATE public.homepage_items
SET secondary_link_href = '/courses'
WHERE secondary_link_href IN ('/admissions', '/admissions/inquiry')
  AND deleted_at IS NULL;

UPDATE public.app_settings
SET value = jsonb_set(
  jsonb_set(
    value,
    '{primary,href}',
    CASE
      WHEN value->'primary'->>'href' IN ('/admissions', '/admissions/inquiry') THEN '"/courses"'::jsonb
      ELSE COALESCE(value->'primary'->'href', '"/courses"'::jsonb)
    END,
    true
  ),
  '{poster_href}',
  CASE
    WHEN value->>'poster_href' IN ('/admissions', '/admissions/inquiry') THEN '"/courses"'::jsonb
    ELSE COALESCE(value->'poster_href', '"/courses"'::jsonb)
  END,
  true
)
WHERE key = 'home_popup'
  AND jsonb_typeof(value) = 'object';
