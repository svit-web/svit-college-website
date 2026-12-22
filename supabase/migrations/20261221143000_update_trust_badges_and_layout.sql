-- 1. Move the Trust band ("trust") directly above Reasons students choose us ("carousel")
--    if a custom homepage_layout array is already saved in app_settings.
UPDATE public.app_settings
SET value = (
  SELECT jsonb_agg(elem ORDER BY new_ord)
  FROM (
    SELECT
      elem,
      CASE
        WHEN elem->>'id' = 'trust' THEN (
          SELECT idx - 0.5
          FROM jsonb_array_elements(public.app_settings.value) WITH ORDINALITY AS c(e, idx)
          WHERE e->>'id' = 'carousel'
          LIMIT 1
        )
        ELSE ord::numeric
      END AS new_ord
    FROM jsonb_array_elements(public.app_settings.value) WITH ORDINALITY AS t(elem, ord)
  ) sub
)
WHERE key = 'homepage_layout'
  AND jsonb_typeof(value) = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(value) AS a(x)
    WHERE x->>'id' = 'carousel'
  )
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(value) AS b(y)
    WHERE y->>'id' = 'trust'
  );

-- 2. Archive accreditation and ISO Certified trust_badge entries.
UPDATE public.homepage_items
SET
  status = 'archived',
  is_active = false,
  deleted_at = COALESCE(deleted_at, timezone('utc'::text, now()))
WHERE item_type = 'trust_badge'
  AND deleted_at IS NULL
  AND (
    title ILIKE '%Accredited%'
    OR title ILIKE '%ISO Certified%'
  );

-- 3. Insert replacement global trust badges (idempotent: skip if already present).
INSERT INTO public.homepage_items (
  scope_type,
  college_id,
  item_type,
  title,
  icon_name,
  sort_order,
  is_active,
  status,
  metadata
)
SELECT
  'global',
  NULL,
  'trust_badge',
  v.title,
  v.icon_name,
  v.sort_order,
  true,
  'published',
  '{}'::jsonb
FROM (
  VALUES
    ('Established 1997',      'Award',         54),
    ('200+ Recruiters',       'Briefcase',     55),
    ('2000+ Alumni Network',  'GraduationCap', 56),
    ('Research & Innovation', 'Lightbulb',     57)
) AS v(title, icon_name, sort_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.homepage_items hi
  WHERE hi.item_type = 'trust_badge'
    AND hi.college_id IS NULL
    AND hi.deleted_at IS NULL
    AND hi.title = v.title
);
