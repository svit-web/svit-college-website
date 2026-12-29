-- Looks for the kinds of database mistakes the 2026-12-25 audit found. Read only.
-- Run it on the database after a migration (MCP execute_sql, or psql -f). No rows means all is well.
-- Something that is right the way it is goes into `allowed`, with the reason.
with allowed (problem, item, reason) as (
  values
    ('unique index counts trashed rows', 'placement_cells', 'one row per college code, never trashed and re-added'),
    ('unique index counts trashed rows', 'media_files', 'one library entry per stored file'),
    ('unique index counts trashed rows', 'roles', 'codes are used in the source code'),
    ('unique index counts trashed rows', 'admin_sections', 'codes are used in the source code'),
    ('privileged function without a check', 'committee_member_phones', 'only phones the public committees page shows'),
    ('privileged function without a check', 'get_table_schema_info', 'signed-in users only; column names, no data'),
    ('privileged function without a check', 'nss_ncc_center_id', 'the id of a public page')
),
found (problem, item, detail) as (
  -- A trashed record must not keep its slug, code or name (audit #15).
  select 'unique index counts trashed rows', c.relname::text, pg_get_indexdef(i.indexrelid)
  from pg_index i
  join pg_class c on c.oid = i.indrelid
  where c.relnamespace = 'public'::regnamespace
    and i.indisunique and not i.indisprimary
    and coalesce(pg_get_expr(i.indpred, i.indrelid), '') !~ 'deleted_at|staff_active|status'
    and exists (
      select 1 from pg_attribute a
      where a.attrelid = c.oid and a.attname = 'deleted_at' and not a.attisdropped
    )

  union all
  -- Visitors must not see drafts or trash (audit #3).
  select 'visitors can read drafts or trash', p.tablename::text, p.policyname || ': ' || p.qual
  from pg_policies p
  where p.schemaname = 'public' and p.cmd in ('SELECT', 'ALL')
    and p.roles && array['anon', 'public']::name[]
    and exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = p.tablename and c.column_name = 'deleted_at'
    )
    and p.qual !~ 'auth\.uid|is_global_admin\(\)$|^\(?is_global_admin|can_write'
    and (
      p.qual !~ 'deleted_at IS NULL'
      or (
        p.qual !~ 'status'
        and exists (
          select 1 from information_schema.columns c
          where c.table_schema = 'public' and c.table_name = p.tablename and c.column_name = 'status'
        )
      )
    )

  union all
  -- Without row security every signed-in or anonymous request can read and write the table.
  select 'row security is off', c.relname::text, 'enable row level security and add policies'
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity

  union all
  -- These functions skip row security, so one that visitors or any signed-in user can call has to
  -- check the caller itself. Trigger functions cannot be called directly.
  select 'privileged function without a check', p.proname::text,
    pg_get_function_identity_arguments(p.oid)
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef
    and p.prorettype <> 'trigger'::regtype
    and (has_function_privilege('anon', p.oid, 'execute')
      or has_function_privilege('authenticated', p.oid, 'execute'))
    and p.prosrc !~* 'auth\.uid|is_global_admin|can_write|has_role|auth\.role|request\.jwt'
)
select f.*
from found f
where not exists (select 1 from allowed a where a.problem = f.problem and a.item = f.item)
order by 1, 2;
