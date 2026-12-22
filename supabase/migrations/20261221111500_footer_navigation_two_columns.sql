-- Replace the 'footer_navigation' menu with 2 clean, balanced columns
-- covering core institute pages only (without parents, student-login,
-- anti-ragging, grievance, or SC/ST cell).

INSERT INTO public.menus (name, code, status)
VALUES ('Footer Navigation', 'footer_navigation', 'published')
ON CONFLICT (code) DO NOTHING;

WITH m AS (
  SELECT id FROM public.menus WHERE code = 'footer_navigation'
)
UPDATE public.menu_items mi
SET
  status = 'archived',
  deleted_at = COALESCE(mi.deleted_at, timezone('utc'::text, now()))
FROM m
WHERE mi.menu_id = m.id
  AND mi.deleted_at IS NULL;

WITH m AS (
  SELECT id FROM public.menus WHERE code = 'footer_navigation'
),
cols AS (
  INSERT INTO public.menu_items (menu_id, title, url, link_type, menu_type, sort_order, status)
  SELECT m.id, c.title, '#', 'external', 'simple', c.sort_order, 'published'
  FROM m, (VALUES ('Quick Links', 1), ('Academics & Careers', 2)) AS c(title, sort_order)
  RETURNING id, menu_id, title
)
INSERT INTO public.menu_items (menu_id, parent_id, title, url, link_type, menu_type, sort_order, status)
SELECT cols.menu_id, cols.id, l.title, l.url, 'external', 'simple', l.sort_order, 'published'
FROM cols
JOIN (VALUES
  ('Quick Links', 'About Us', '/about', 1),
  ('Quick Links', 'Colleges', '/colleges', 2),
  ('Quick Links', 'Campus Life', '/campus-life', 3),
  ('Quick Links', 'Events', '/campus-life/events', 4),
  ('Quick Links', 'Gallery', '/gallery', 5),
  ('Quick Links', 'News', '/news', 6),
  ('Academics & Careers', 'Programmes', '/courses', 1),
  ('Academics & Careers', 'Intake & Fees', '/admissions/intake-fees', 2),
  ('Academics & Careers', 'Scholarships', '/admissions/scholarships', 3),
  ('Academics & Careers', 'Placement', '/placement', 4),
  ('Academics & Careers', 'Careers', '/careers', 5),
  ('Academics & Careers', 'Alumni', 'https://alumni.svitvasad.ac.in', 6)
) AS l(col, title, url, sort_order) ON l.col = cols.title;
