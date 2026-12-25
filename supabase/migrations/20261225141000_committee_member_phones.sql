-- The committees page shows the phone of members linked to a staff profile. This returns only
-- those phones, so staff_profiles.phone itself can stay private.
create or replace function public.committee_member_phones()
returns table (member_id uuid, phone text)
language sql
stable
security definer
set search_path to ''
as $function$
  select m.id, s.phone
  from public.committee_members m
  join public.committees c on c.id = m.committee_id
  join public.staff_profiles s on s.id = m.staff_profile_id
  where m.deleted_at is null and m.status = 'published'
    and c.deleted_at is null and c.status = 'published'
    and s.deleted_at is null and s.status = 'published'
    and nullif(btrim(s.phone), '') is not null;
$function$;

revoke execute on function public.committee_member_phones() from public;
grant execute on function public.committee_member_phones() to anon, authenticated;
