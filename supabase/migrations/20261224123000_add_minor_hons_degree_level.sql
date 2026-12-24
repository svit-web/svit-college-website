-- Add "Minor/Hons." option to public.degree_level enum.
-- Keep standalone (outside a transaction) for Postgres compatibility,
-- then reload PostgREST schema cache so /admin/tables/courses picks it up.
ALTER TYPE public.degree_level ADD VALUE IF NOT EXISTS 'Minor/Hons.';
NOTIFY pgrst, 'reload schema';
