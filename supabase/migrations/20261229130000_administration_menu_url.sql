-- Point Main Navigation -> Academics -> Administration directly to /administration.
-- Safe to run whether 20261229124500_institute_wide_departments.sql was already applied or not.

BEGIN;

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
UPDATE public.menu_items mi
   SET url = '/administration'
  FROM academics_parent ap
 WHERE mi.menu_id = ap.menu_id
   AND mi.parent_id = ap.parent_id
   AND mi.url = '/departments/ADMINISTRATOR'
   AND mi.deleted_at IS NULL;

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
INSERT INTO public.menu_items (
  menu_id, parent_id, title, url, link_type, menu_type, sort_order, status
)
SELECT ap.menu_id, ap.parent_id, 'Administration', '/administration', 'external', 'simple', 6, 'published'
  FROM academics_parent ap
 WHERE NOT EXISTS (
   SELECT 1
     FROM public.menu_items existing
    WHERE existing.menu_id = ap.menu_id
      AND existing.parent_id = ap.parent_id
      AND existing.url = '/administration'
      AND existing.deleted_at IS NULL
 );

COMMIT;
