-- Point any published menu link targeting /about/media directly to /gallery.

UPDATE public.menu_items
SET url = '/gallery'
WHERE url = '/about/media'
  AND deleted_at IS NULL;
