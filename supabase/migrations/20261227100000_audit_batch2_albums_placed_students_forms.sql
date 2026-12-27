-- Audit batch 2, package A: #42, #17, #43.

-- #42. An entry with a photo album could not be deleted permanently. The trigger deleted the
-- album BEFORE the entry, which made the foreign key update the entry that was being deleted
-- ("tuple to be deleted was already modified"). It now runs AFTER the delete, and keeps the
-- album when another entry still uses it.
CREATE OR REPLACE FUNCTION public.cascade_entry_hard_delete_to_album()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  DELETE FROM public.gallery_albums a
  WHERE a.id = OLD.album_id
    AND NOT EXISTS (SELECT 1 FROM public.achievements e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.centers e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.events e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.facilities e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.posts e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.sports e WHERE e.album_id = a.id)
    AND NOT EXISTS (SELECT 1 FROM public.student_clubs e WHERE e.album_id = a.id);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['achievements', 'centers', 'events', 'facilities', 'posts', 'sports',
                           'student_clubs'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_cascade_hard_delete_to_album ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_cascade_hard_delete_to_album AFTER DELETE ON public.%I
         FOR EACH ROW WHEN (OLD.album_id IS NOT NULL)
         EXECUTE FUNCTION public.cascade_entry_hard_delete_to_album()', t);
  END LOOP;
END;
$$;

-- #17. Restore and bulk publish write updated_by, which this table did not have.
ALTER TABLE public.placed_students
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES public.user_profiles (id) ON DELETE SET NULL;

-- #43. Visitors could read who receives each form's submissions. They only need these columns.
REVOKE SELECT ON public.inquiry_forms FROM anon;
GRANT SELECT (id, form_name, slug, fields_config, status, deleted_at)
  ON public.inquiry_forms TO anon;
