-- Point the top-level Main Navigation "Academics" item (and its "Academics overview" link)
-- from /admissions to /courses.

UPDATE public.menu_items AS item
SET url = '/courses'
FROM public.menus AS m
WHERE item.menu_id = m.id
  AND m.code = 'main_navigation'
  AND item.parent_id IS NULL
  AND item.title = 'Academics'
  AND item.deleted_at IS NULL
  AND item.url IS DISTINCT FROM '/courses';
