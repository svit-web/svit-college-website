-- Soft-delete the /admissions child entry from the Main Navigation "Academics" submenu.
-- Does not alter the top-level "Academics" item itself or the /admissions page.

UPDATE public.menu_items AS child
SET
  status = 'archived',
  deleted_at = COALESCE(child.deleted_at, timezone('utc'::text, now()))
FROM public.menu_items AS parent
JOIN public.menus AS m ON m.id = parent.menu_id
WHERE child.parent_id = parent.id
  AND m.code = 'main_navigation'
  AND parent.parent_id IS NULL
  AND parent.title = 'Academics'
  AND child.url = '/admissions'
  AND child.deleted_at IS NULL;
