-- Audit batch 2, package C: #15, #41, #22, #27.

-- ---------------------------------------------------------------------------
-- #15 and #41. Slugs, codes, names and titles are unique among records that are not in the
-- trash. Posts, achievements and albums get one slug across all departments, because their
-- public address does not contain the department. Event addresses do, so events stay unique
-- per department.
--
-- Still strict, trash included:
--   placement_cells.college_code   save_placement_changes() uses ON CONFLICT on it
--   media_files.file_path          the address of one stored file, never typed by hand
--   roles.code, roles.name, admin_sections.code   the application refers to these by code
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX centers_live_slug_key ON public.centers (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX colleges_live_slug_key ON public.colleges (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX colleges_live_code_key ON public.colleges (code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX content_categories_live_slug_key
  ON public.content_categories (slug, module_type) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX courses_live_code_key ON public.courses (code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX departments_live_code_key
  ON public.departments (college_id, code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX designations_live_title_key
  ON public.designations (title) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX facilities_live_slug_key ON public.facilities (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX inquiry_forms_live_slug_key
  ON public.inquiry_forms (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX inquiry_forms_live_name_key
  ON public.inquiry_forms (form_name) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX institutes_live_slug_key ON public.institutes (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX menus_live_code_key ON public.menus (code) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX pages_live_slug_key ON public.pages (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX pages_live_homepage_key
  ON public.pages (is_homepage) WHERE is_homepage AND deleted_at IS NULL;
CREATE UNIQUE INDEX sports_live_slug_key ON public.sports (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX student_clubs_live_slug_key
  ON public.student_clubs (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX trusts_live_slug_key ON public.trusts (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX events_live_slug_dept_key
  ON public.events (department_id, slug) WHERE department_id IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX events_live_slug_global_key
  ON public.events (slug) WHERE department_id IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX media_folders_live_name_dept_key
  ON public.media_folders (department_id, name, parent_id)
  WHERE department_id IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX media_folders_live_name_global_key
  ON public.media_folders (name, parent_id) WHERE department_id IS NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX posts_live_slug_key ON public.posts (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX achievements_live_slug_key
  ON public.achievements (slug) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX gallery_albums_live_slug_key
  ON public.gallery_albums (slug) WHERE deleted_at IS NULL;

ALTER TABLE public.centers DROP CONSTRAINT unique_centers_slug;
ALTER TABLE public.colleges DROP CONSTRAINT colleges_slug_key, DROP CONSTRAINT colleges_code_key;
ALTER TABLE public.content_categories DROP CONSTRAINT unique_category_slug;
ALTER TABLE public.courses DROP CONSTRAINT courses_code_key;
ALTER TABLE public.departments DROP CONSTRAINT unique_college_dept_code;
ALTER TABLE public.designations DROP CONSTRAINT designations_title_key;
ALTER TABLE public.facilities DROP CONSTRAINT unique_facility_slug;
ALTER TABLE public.inquiry_forms DROP CONSTRAINT unique_form_name;
DROP INDEX public.inquiry_forms_slug_key;
ALTER TABLE public.institutes DROP CONSTRAINT institutes_slug_key;
ALTER TABLE public.menus DROP CONSTRAINT unique_menu_code;
ALTER TABLE public.pages DROP CONSTRAINT unique_page_slug;
DROP INDEX public.unique_homepage;
ALTER TABLE public.sports DROP CONSTRAINT sports_slug_key;
ALTER TABLE public.student_clubs DROP CONSTRAINT unique_club_slug;
ALTER TABLE public.trusts DROP CONSTRAINT trusts_slug_key;
DROP INDEX public.unique_event_slug_dept, public.unique_event_slug_global,
  public.unique_folder_parent_dept, public.unique_folder_parent_global,
  public.unique_post_slug_dept, public.unique_post_slug_global,
  public.unique_achievement_slug_dept, public.unique_achievement_slug_global,
  public.unique_album_slug_dept, public.unique_album_slug_global;

-- Says who holds the value, on create, edit and restore. The indexes above stay as the
-- guarantee when two people save at once.
-- Arguments: value column, its label, the holder's name column, optional group column.
CREATE OR REPLACE FUNCTION public.check_live_unique()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_row jsonb := to_jsonb(NEW);
  v_value text := v_row ->> TG_ARGV[0];
  v_group_filter text := '';
  v_holder text;
BEGIN
  IF NEW.deleted_at IS NOT NULL OR v_value IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_NARGS > 3 THEN
    v_group_filter := format(' AND t.%I::text IS NOT DISTINCT FROM %L',
                             TG_ARGV[3], v_row ->> TG_ARGV[3]);
  END IF;
  EXECUTE format(
    'SELECT t.%I::text FROM public.%I t
      WHERE t.id <> $1 AND t.deleted_at IS NULL AND t.%I = $2%s LIMIT 1',
    TG_ARGV[2], TG_TABLE_NAME, TG_ARGV[0], v_group_filter)
  INTO v_holder USING NEW.id, v_value;
  IF v_holder IS NOT NULL THEN
    RAISE EXCEPTION '% "%" is already used by "%". Nothing was saved. Change one of the two and try again.',
      TG_ARGV[1], v_value, v_holder
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.check_live_unique() FROM PUBLIC, anon, authenticated;

-- Triggers run in name order: "zz_" puts these after normalize_slug_trigger and the
-- before_write triggers.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('centers', 'slug', 'Slug', 'name', NULL),
      ('colleges', 'slug', 'Slug', 'name', NULL),
      ('colleges', 'code', 'Code', 'name', NULL),
      ('content_categories', 'slug', 'Slug', 'name', 'module_type'),
      ('courses', 'code', 'Code', 'name', NULL),
      ('departments', 'code', 'Code', 'name', 'college_id'),
      ('designations', 'title', 'Title', 'title', NULL),
      ('facilities', 'slug', 'Slug', 'name', NULL),
      ('inquiry_forms', 'slug', 'Slug', 'form_name', NULL),
      ('inquiry_forms', 'form_name', 'Form name', 'form_name', NULL),
      ('institutes', 'slug', 'Slug', 'name', NULL),
      ('menus', 'code', 'Code', 'name', NULL),
      ('pages', 'slug', 'Slug', 'title', NULL),
      ('sports', 'slug', 'Slug', 'name', NULL),
      ('student_clubs', 'slug', 'Slug', 'name', NULL),
      ('trusts', 'slug', 'Slug', 'name', NULL),
      ('events', 'slug', 'Slug', 'title', 'department_id'),
      ('posts', 'slug', 'Slug', 'title', NULL),
      ('achievements', 'slug', 'Slug', 'title', NULL),
      ('gallery_albums', 'slug', 'Slug', 'title', NULL)
    ) AS v(tbl, col, label, name_col, group_col)
  LOOP
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE INSERT OR UPDATE OF %I, deleted_at%s ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.check_live_unique(%L, %L, %L%s)',
      'zz_live_unique_' || r.col, r.col,
      CASE WHEN r.group_col IS NULL THEN '' ELSE format(', %I', r.group_col) END,
      r.tbl, r.col, r.label, r.name_col,
      CASE WHEN r.group_col IS NULL THEN '' ELSE format(', %L', r.group_col) END);
  END LOOP;
END;
$$;

-- A cleaned-up slug only has to avoid live records now.
CREATE OR REPLACE FUNCTION public.normalize_slug()
RETURNS trigger
LANGUAGE plpgsql
AS $$
declare
  base text;
  candidate text;
  suffix int := 1;
  collision_count int;
begin
  if new.slug is null or new.slug !~* '^[a-z0-9]+(-[a-z0-9]+)*$' then
    base := trim(both '-' from regexp_replace(lower(coalesce(new.slug, '')), '[^a-z0-9]+', '-', 'g'));
    if base = '' then
      base := 'item-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
    end if;

    candidate := base;
    loop
      execute format('select count(*) from %I where slug = $1 and id is distinct from $2 and deleted_at is null', tg_table_name)
        into collision_count
        using candidate, new.id;
      exit when collision_count = 0;
      suffix := suffix + 1;
      candidate := base || '-' || suffix;
    end loop;

    new.slug := candidate;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- #22. Restoring brings back the status a record had when it was deleted, instead of
-- publishing everything. Done in the database so every delete and restore path is covered,
-- including the album and photos that follow an entry.
-- Records trashed before this migration: a status other than "archived" is still their real
-- one; "archived" was written by the delete, so they come back as a draft. The exception is
-- an entry's own album and its photos: their status cannot be edited in the entry's form, so
-- a draft would hide the photos for good. The entry itself still decides what is public.
-- Not covered: user_roles and user_section_grants (access grants, see User Management) and
-- inquiry_submissions (its status is unread/read/replied and deleting does not change it).
-- ---------------------------------------------------------------------------
CREATE TABLE public.trash_status (
  table_name text NOT NULL,
  row_id uuid NOT NULL,
  status text NOT NULL,
  PRIMARY KEY (table_name, row_id)
);
COMMENT ON TABLE public.trash_status IS
  'Status of each trashed record at the moment it was deleted. Written only by remember_trash_status().';
ALTER TABLE public.trash_status ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.trash_status FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.remember_trash_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.trash_status WHERE table_name = TG_TABLE_NAME AND row_id = OLD.id;
    RETURN NULL;
  END IF;

  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    INSERT INTO public.trash_status (table_name, row_id, status)
    VALUES (TG_TABLE_NAME, OLD.id, OLD.status::text)
    ON CONFLICT (table_name, row_id) DO UPDATE SET status = excluded.status;
  ELSIF OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL THEN
    DELETE FROM public.trash_status
    WHERE table_name = TG_TABLE_NAME AND row_id = OLD.id
    RETURNING status INTO v_status;
    NEW.status := coalesce(
      v_status,
      CASE
        WHEN OLD.status::text <> 'archived' THEN OLD.status::text
        WHEN TG_TABLE_NAME = 'gallery_media' THEN 'published'
        WHEN TG_TABLE_NAME = 'gallery_albums' AND to_jsonb(OLD) ->> 'owner_table' IS NOT NULL
          THEN 'published'
        ELSE 'draft'
      END);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.remember_trash_status() FROM PUBLIC, anon, authenticated;

-- "a0_" runs first, so the other triggers already see the restored status.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables tb
      ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
     AND tb.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public'
      AND c.column_name IN ('id', 'status', 'deleted_at')
      AND c.table_name NOT IN ('user_roles', 'user_section_grants', 'inquiry_submissions')
    GROUP BY c.table_name
    HAVING count(*) = 3
  LOOP
    EXECUTE format(
      'CREATE TRIGGER a0_remember_trash_status BEFORE UPDATE OF deleted_at ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.remember_trash_status()', t);
    EXECUTE format(
      'CREATE TRIGGER a0_forget_trash_status AFTER DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.remember_trash_status()', t);
  END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- #27. A trashed or archived person no longer holds on to their muster number. It stays on
-- their record, and is checked again when they come back.
-- ---------------------------------------------------------------------------
ALTER TABLE public.staff_department_assignments
  ADD COLUMN staff_active boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.staff_department_assignments.staff_active IS
  'False while the person is trashed or archived. Kept by triggers, do not write to it.';

UPDATE public.staff_department_assignments sda
SET staff_active = false
FROM public.staff_profiles sp
WHERE sp.id = sda.staff_id AND (sp.deleted_at IS NOT NULL OR sp.status = 'archived');

DROP INDEX public.staff_assignments_dept_muster_unique;
CREATE UNIQUE INDEX staff_assignments_dept_muster_unique
  ON public.staff_department_assignments (department_id, muster_number)
  WHERE deleted_at IS NULL AND status <> 'archived' AND staff_active AND muster_number IS NOT NULL;

CREATE OR REPLACE FUNCTION public.staff_assignment_set_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  NEW.staff_active := EXISTS (
    SELECT 1 FROM public.staff_profiles sp
    WHERE sp.id = NEW.staff_id AND sp.deleted_at IS NULL AND sp.status <> 'archived');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.staff_assignment_set_active() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER staff_assignment_set_active
  BEFORE INSERT OR UPDATE OF staff_id, staff_active ON public.staff_department_assignments
  FOR EACH ROW EXECUTE FUNCTION public.staff_assignment_set_active();

CREATE OR REPLACE FUNCTION public.staff_profile_sync_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_active boolean := NEW.deleted_at IS NULL AND NEW.status <> 'archived';
  v_clash text;
BEGIN
  IF v_active = (OLD.deleted_at IS NULL AND OLD.status <> 'archived') THEN
    RETURN NULL;
  END IF;
  IF v_active THEN
    SELECT format('Muster number %s in %s now belongs to %s', mine.muster_number, d.name,
                  concat_ws(' ', sp.first_name, sp.last_name))
    INTO v_clash
    FROM public.staff_department_assignments mine
    JOIN public.staff_department_assignments other
      ON other.department_id = mine.department_id
     AND other.muster_number = mine.muster_number
     AND other.id <> mine.id
     AND other.deleted_at IS NULL AND other.status <> 'archived' AND other.staff_active
    JOIN public.staff_profiles sp ON sp.id = other.staff_id
    JOIN public.departments d ON d.id = mine.department_id
    WHERE mine.staff_id = NEW.id AND mine.deleted_at IS NULL AND mine.status <> 'archived'
    LIMIT 1;
    IF v_clash IS NOT NULL THEN
      RAISE EXCEPTION '%, so % was not brought back. Change that number first, then try again.',
        v_clash, concat_ws(' ', NEW.first_name, NEW.last_name)
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;
  UPDATE public.staff_department_assignments SET staff_active = v_active WHERE staff_id = NEW.id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.staff_profile_sync_active() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER staff_profile_sync_active
  AFTER UPDATE OF status, deleted_at ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.staff_profile_sync_active();

NOTIFY pgrst, 'reload schema';
