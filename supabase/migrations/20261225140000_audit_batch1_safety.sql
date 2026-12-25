-- Audit 2026-12-25, batch 1. See docs/audits/2026-12-25-admin-and-site-bug-audit.md (#1, 2, 3, 6, 7, 8).
-- Safe to apply before the matching code is deployed: the old save_placement_content stays
-- until 20261225150000_audit_batch1_cleanup.sql.

-- 1. Public reads: the public key only sees published rows that are not in the trash.
--    Signed-in admins keep the read access they had.
do $$
declare
  r record;
  t text;
begin
  foreach t in array array[
    'accreditations', 'achievements', 'board_members', 'centers', 'colleges', 'committee_members',
    'committees', 'content_categories', 'courses', 'departments', 'designations', 'downloads',
    'events', 'facilities', 'gallery_albums', 'gallery_media', 'homepage_items', 'institutes',
    'menu_items', 'menus', 'mous', 'pages', 'placed_students', 'posts', 'recruiters',
    'scholarships', 'seo_metadata', 'staff_department_assignments', 'staff_posts',
    'staff_profiles', 'student_clubs', 'trusts'
  ] loop
    for r in
      select policyname, roles from pg_policies
      where schemaname = 'public' and tablename = t and cmd = 'SELECT'
        and (roles @> '{anon}' or roles @> '{public}')
        and (qual = 'true' or t in ('placed_students', 'scholarships'))
    loop
      execute format('drop policy %I on public.%I', r.policyname, t);
      -- A policy for everyone also covered signed-in users, so keep that part.
      if r.roles @> '{public}' then
        execute format('drop policy if exists %I on public.%I', 'Authenticated read ' || t, t);
        if t in ('placed_students', 'scholarships') then
          execute format(
            'create policy %I on public.%I for select to authenticated using (status = ''published'')',
            'Authenticated read ' || t, t);
        else
          execute format(
            'create policy %I on public.%I for select to authenticated using (true)',
            'Authenticated read ' || t, t);
        end if;
      end if;
    end loop;
    execute format('drop policy if exists %I on public.%I', 'Public read published ' || t, t);
    execute format(
      'create policy %I on public.%I for select to anon using (status = ''published'' and deleted_at is null)',
      'Public read published ' || t, t);
  end loop;
end $$;

-- 2. Staff gender and account ids are not readable with the public key. A column added to
--    staff_profiles later is private until it is granted here. phone and metadata stay readable
--    until 20261225150000: the site version live at this point still selects both.
revoke select on public.staff_profiles from anon;
grant select (
  id, title, first_name, middle_name, last_name, email, phone, bio, office_hours, social_links, metadata,
  expertise, employee_code, photo_url, rank_group, designation, qualification, muster_number,
  status, deleted_at, created_at, updated_at
) on public.staff_profiles to anon;

-- 3. Trash: an album takes only its live photos with it, and a restore brings back only what
--    went to the trash at the same moment. Photos deleted earlier stay deleted.
create or replace function public.cascade_entry_soft_delete_to_album()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.album_id is null then
    return new;
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    update gallery_albums
    set deleted_at = new.deleted_at, deleted_by = new.deleted_by, status = 'archived'
    where id = new.album_id and deleted_at is null;
  elsif new.deleted_at is null then
    update gallery_albums
    set deleted_at = null, deleted_by = null, status = 'published'
    where id = new.album_id and deleted_at = old.deleted_at;
  end if;
  return new;
end;
$function$;

create or replace function public.cascade_album_soft_delete_to_media()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    update gallery_media
    set deleted_at = new.deleted_at, deleted_by = new.deleted_by, status = 'archived'
    where album_id = new.id and deleted_at is null;
  elsif new.deleted_at is null then
    update gallery_media
    set deleted_at = null, deleted_by = null, status = 'published'
    where album_id = new.id and deleted_at = old.deleted_at;
  end if;
  return new;
end;
$function$;

-- 4. Permanent delete: refuse while live records still belong to the row. Without this the
--    foreign keys delete them too, with no warning and nothing left in the trash.
create or replace function public.guard_permanent_delete()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  r record;
  v_live bigint;
  v_trashed bigint;
  v_live_parts text[] := '{}';
  v_trash_parts text[] := '{}';
begin
  for r in
    select c.conrelid::regclass as child, replace(cl.relname, '_', ' ') as label,
           a.attname, c.confdeltype
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class cl on cl.oid = c.conrelid
    join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.confrelid = tg_relid
      and exists (
        select 1 from pg_catalog.pg_attribute d
        where d.attrelid = c.conrelid and d.attname = 'deleted_at' and not d.attisdropped
      )
    order by cl.relname
  loop
    execute format(
      'select count(*) filter (where deleted_at is null), count(*) filter (where deleted_at is not null) from %s where %I = $1',
      r.child, r.attname)
    into v_live, v_trashed using old.id;
    if v_live > 0 then
      v_live_parts := v_live_parts || format('%s (%s)', r.label, v_live);
    elsif v_trashed > 0 and r.confdeltype in ('a', 'r') then
      v_trash_parts := v_trash_parts || format('%s (%s)', r.label, v_trashed);
    end if;
  end loop;

  if cardinality(v_live_parts) > 0 then
    raise exception using errcode = '23503', message = format(
      'these records still belong to it: %s. Move them somewhere else or to the trash first.',
      array_to_string(v_live_parts, ', '));
  end if;
  if cardinality(v_trash_parts) > 0 then
    raise exception using errcode = '23503', message = format(
      'these records in the trash still belong to it: %s. Delete them permanently first.',
      array_to_string(v_trash_parts, ', '));
  end if;
  return old;
end;
$function$;

revoke execute on function public.guard_permanent_delete() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'trusts', 'institutes', 'colleges', 'departments', 'facilities', 'inquiry_forms', 'menus', 'roles'
  ] loop
    execute format('drop trigger if exists guard_permanent_delete on public.%I', t);
    execute format(
      'create trigger guard_permanent_delete before delete on public.%I for each row execute function public.guard_permanent_delete()',
      t);
  end loop;
end $$;

-- 5. Placement hub: the page sends only what changed and the exact ids that were removed.
--    An empty or outdated list can no longer trash anything. Returns the names of records
--    that were not updated because someone else had moved them to the trash.
create or replace function public.save_placement_changes(
  p_cell jsonb,
  p_students jsonb,
  p_recruiters jsonb,
  p_removed_student_ids uuid[],
  p_removed_recruiter_ids uuid[]
)
returns text[]
language plpgsql
set search_path to 'public'
as $function$
declare
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_row jsonb;
  v_college_id uuid;
  v_sort_order integer;
  v_status text;
  v_skipped text[] := '{}';
  v_now timestamptz := clock_timestamp();
  v_uid uuid := auth.uid();
begin
  if not (is_global_admin() or can_write_section('placement')) then
    raise exception using errcode = '42501',
      message = 'You do not have permission to edit Training & Placement. Ask a global admin for access.';
  end if;

  -- Overview row. Null means nothing on it changed.
  if p_cell is not null and jsonb_typeof(p_cell) = 'object' then
    insert into placement_cells (
      college_code, hero_title, hero_subtitle, about_text,
      officer_name, officer_designation, officer_phone, officer_email, officer_photo_url,
      status, metadata, created_by, updated_by
    ) values (
      'overview',
      p_cell->>'heroTitle', p_cell->>'heroSubtitle', p_cell->>'aboutText',
      p_cell->'officer'->>'name', p_cell->'officer'->>'designation',
      p_cell->'officer'->>'phone', p_cell->'officer'->>'email', p_cell->'officer'->>'photo',
      'published',
      jsonb_build_object(
        'highestPackage', p_cell->>'highestPackage',
        'averagePackage', p_cell->>'averagePackage',
        'sectionConfig', p_cell->'sectionConfig',
        'graphicalData', p_cell->'graphicalData'
      ),
      v_uid, v_uid
    )
    on conflict (college_code) do update set
      hero_title = excluded.hero_title,
      hero_subtitle = excluded.hero_subtitle,
      about_text = excluded.about_text,
      officer_name = excluded.officer_name,
      officer_designation = excluded.officer_designation,
      officer_phone = excluded.officer_phone,
      officer_email = excluded.officer_email,
      officer_photo_url = excluded.officer_photo_url,
      status = excluded.status,
      metadata = excluded.metadata,
      updated_by = v_uid;
  end if;

  for v_row in select * from jsonb_array_elements(coalesce(p_students, '[]'::jsonb)) loop
    select id into v_college_id from colleges
      where slug = (v_row->>'collegeId') and deleted_at is null;
    if v_college_id is null then
      raise exception '"%" has no valid college. Open the card and choose one.', v_row->>'studentName';
    end if;
    v_sort_order := case
      when btrim(coalesce(v_row->>'sortOrder', '')) ~ '^-?[0-9]+$'
        then btrim(v_row->>'sortOrder')::integer
    end;
    v_status := case when v_row->>'status' in ('draft', 'archived') then v_row->>'status' else 'published' end;

    if (v_row->>'id') ~ c_uuid then
      update placed_students set
        college_id = v_college_id,
        student_name = v_row->>'studentName',
        company_name = v_row->>'companyName',
        batch_year = nullif(v_row->>'batchYear', ''),
        photo_url = v_row->>'photo',
        sort_order = v_sort_order,
        status = v_status
      where id = (v_row->>'id')::uuid and deleted_at is null;
      if not found then
        v_skipped := v_skipped || (v_row->>'studentName');
      end if;
    else
      insert into placed_students (
        college_id, student_name, company_name, batch_year, photo_url, sort_order, status
      ) values (
        v_college_id, v_row->>'studentName', v_row->>'companyName',
        nullif(v_row->>'batchYear', ''), v_row->>'photo', v_sort_order, v_status
      );
    end if;
  end loop;

  update placed_students set deleted_at = v_now, deleted_by = v_uid
  where deleted_at is null and id = any(coalesce(p_removed_student_ids, '{}'));

  for v_row in select * from jsonb_array_elements(coalesce(p_recruiters, '[]'::jsonb)) loop
    if (v_row->>'id') ~ c_uuid then
      update recruiters set
        company_name = v_row->>'companyName',
        logo_url = v_row->>'logo',
        sort_order = (v_row->>'sortOrder')::integer,
        updated_by = v_uid
      where id = (v_row->>'id')::uuid and deleted_at is null;
      if not found then
        v_skipped := v_skipped || (v_row->>'companyName');
      end if;
    else
      insert into recruiters (company_name, logo_url, sort_order, status, created_by, updated_by)
      values (v_row->>'companyName', v_row->>'logo', (v_row->>'sortOrder')::integer, 'published', v_uid, v_uid);
    end if;
  end loop;

  update recruiters set deleted_at = v_now, deleted_by = v_uid
  where deleted_at is null and id = any(coalesce(p_removed_recruiter_ids, '{}'));

  return v_skipped;
end;
$function$;

revoke execute on function public.save_placement_changes(jsonb, jsonb, jsonb, uuid[], uuid[]) from public, anon;
grant execute on function public.save_placement_changes(jsonb, jsonb, jsonb, uuid[], uuid[]) to authenticated;

-- 6. People with exactly one live department and no primary one: make it the primary.
update public.staff_department_assignments a
set is_primary = true
where a.deleted_at is null and a.status = 'published' and not a.is_primary
  and (select count(*) from public.staff_department_assignments b
       where b.staff_id = a.staff_id and b.deleted_at is null) = 1;
