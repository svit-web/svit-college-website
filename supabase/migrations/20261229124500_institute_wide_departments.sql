-- Option A: Support institute-wide (non-college) departments such as Administration.
-- Allows public.departments.college_id to be NULL, classifies departments via
-- department_type ('academic' | 'administrative' | 'support'), moves ADMINISTRATOR
-- out of SVIT Engineering, and adds an idempotent link under Main Navigation -> Academics.

BEGIN;

-- 1. Allow institute-wide (non-college) departments
ALTER TABLE public.departments
  ALTER COLUMN college_id DROP NOT NULL;

-- 2. Add department_type classification
ALTER TABLE public.departments
  ADD COLUMN IF NOT EXISTS department_type text NOT NULL DEFAULT 'academic';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'departments_department_type_check'
       AND conrelid = 'public.departments'::regclass
  ) THEN
    ALTER TABLE public.departments
      ADD CONSTRAINT departments_department_type_check
      CHECK (department_type IN ('academic', 'administrative', 'support'));
  END IF;
END $$;

-- 3. Move ADMINISTRATOR out of SVIT Engineering
UPDATE public.departments
   SET college_id = NULL,
       department_type = 'administrative',
       show_in_menu = false
 WHERE code = 'ADMINISTRATOR'
   AND deleted_at IS NULL;

-- Optional: uncomment to also move Library Department (LIB)
-- UPDATE public.departments
--    SET college_id = NULL,
--        department_type = 'support',
--        show_in_menu = false
--  WHERE code = 'LIB'
--    AND deleted_at IS NULL;

-- 4. Add link under Main Navigation -> Academics submenu (idempotent)
-- Uses link_type = 'external' because menu_item_url_check ties 'internal' to a CMS page_id.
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
SELECT ap.menu_id, ap.parent_id, 'Administration', '/departments/ADMINISTRATOR', 'external', 'simple', 6, 'published'
  FROM academics_parent ap
 WHERE NOT EXISTS (
   SELECT 1
     FROM public.menu_items existing
    WHERE existing.menu_id = ap.menu_id
      AND existing.parent_id = ap.parent_id
      AND existing.url = '/departments/ADMINISTRATOR'
      AND existing.deleted_at IS NULL
 );

COMMIT;
