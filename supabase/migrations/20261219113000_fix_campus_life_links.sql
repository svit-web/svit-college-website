-- Fix broken/legacy Campus Life links in homepage_items and assign an explicit
-- category to Auditorium so it consistently routes under amenities.

UPDATE public.homepage_items
SET link_href = '/campus-life/sports-and-athletics#cricket'
WHERE item_type = 'campus_life_tile'
  AND link_href = '/campus-life/facilities/co-curriculum/cricket'
  AND deleted_at IS NULL;

UPDATE public.homepage_items
SET link_href = '/campus-life/sports-and-athletics#football'
WHERE item_type = 'campus_life_tile'
  AND link_href = '/campus-life/facilities/co-curriculum/football'
  AND deleted_at IS NULL;

UPDATE public.homepage_items
SET link_href = '/campus-life/central-library'
WHERE item_type = 'campus_life_tile'
  AND link_href = '/campus-life/facilities/academic/library'
  AND deleted_at IS NULL;

UPDATE public.homepage_items
SET link_href = '/campus-life/nss-ncc'
WHERE item_type = 'campus_life_tile'
  AND link_href = '/student-corner/nss-ncc'
  AND deleted_at IS NULL;

UPDATE public.facilities
SET category = 'amenities'
WHERE slug = 'auditorium'
  AND category IS NULL
  AND department_id IS NULL
  AND deleted_at IS NULL;
