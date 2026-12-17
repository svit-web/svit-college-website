-- Initialize leadership.trustees array on the 'about' page metadata if not present.
-- Managed in /admin/page-editors/about (LeadershipMessagesEditor) and displayed
-- below Board of Management on /about/board-of-management.
-- Safe to re-run (idempotent): preserves any existing leadership.trustees entries.

UPDATE public.pages
SET metadata = jsonb_set(
  metadata,
  '{leadership,trustees}',
  COALESCE(metadata->'leadership'->'trustees', '[]'::jsonb),
  true
)
WHERE slug = 'about'
  AND jsonb_typeof(metadata->'leadership') = 'object';
