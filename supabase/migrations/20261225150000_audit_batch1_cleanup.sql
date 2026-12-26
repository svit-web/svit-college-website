-- Audit 2026-12-25, batch 1, second half. Apply after the matching code is live.

-- Staff phones are private, except on the committees page (committee_member_phones). Staff
-- metadata holds import and review notes. The site no longer reads either column.
revoke select (phone, metadata) on public.staff_profiles from anon;

-- The old placement save trashed every record missing from the list it was sent. Only a tab
-- opened before the update still calls it.
create or replace function public.save_placement_content(p_cell jsonb, p_students jsonb, p_recruiters jsonb)
returns void
language plpgsql
set search_path to 'public'
as $function$
begin
  raise exception 'This page is out of date, so nothing was saved. Reload it and make your change again.';
end;
$function$;
