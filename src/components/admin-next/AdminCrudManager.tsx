"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { publicSupabase } from "@/lib/supabase-public";
import { MediaUploader } from "./MediaUploader";
import { SeoEditor, saveSeo, type SeoDraft } from "./SeoEditor";
import { EntryPhotosEditor } from "./EntryPhotosEditor";
import {
  MetadataEditor,
  MetadataListField,
  type JsonObject,
  type JsonValue,
} from "./MetadataEditor";
import { SearchableCombobox } from "./SearchableCombobox";
import { EventReusePicker, type ReuseSource } from "./EventReusePicker";
import { sendPasswordResetForUser } from "@/app/admin/actions";
import { writeAuditLog } from "@/lib/audit-log";
import { containsPattern } from "@/lib/like-pattern";
import { EditConflictError, saveRecord } from "@/lib/save-record";
import { useUploading } from "@/hooks/useUploading";
import { useUserScope, type ScopeLevel } from "@/hooks/useUserScope";
import { GLOBAL_ONLY_TABLE_IDS, hasRouteSectionGrant } from "@/lib/admin-sections";
import { EVENT_TYPE_LABELS } from "@/lib/event-types";
import type { AdminOption } from "@/lib/admin-option-sets";
import {
  ACHIEVEMENT_CATEGORY_OPTIONS,
  CONTACT_NUMBER_KIND_OPTIONS,
  DOWNLOAD_CATEGORY_OPTIONS,
  FACILITY_CATEGORY_OPTIONS,
  GALLERY_MEDIA_TYPE_OPTIONS,
  LIBRARY_INFO_KIND_OPTIONS,
  CENTER_MEMBER_GROUP_OPTIONS,
  CENTER_PROGRAM_TYPE_OPTIONS,
  DEPARTMENT_TYPE_OPTIONS,
  LIBRARY_RESOURCE_CATEGORY_OPTIONS,
  MENU_TYPE_OPTIONS,
  SPORT_CATEGORY_OPTIONS,
} from "@/lib/admin-option-sets";
import { validateAboutPageMetadata } from "@/lib/page-metadata-validation";
import { toSlug, toCode, toCodeStrict } from "@/lib/code-generator";
import type { AdminUser } from "@/app/lib/auth/admin";
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type CellContext,
  type ColumnDef,
  type HeaderContext,
  type SortingState,
} from "@tanstack/react-table";
import {
  Plus,
  Edit2,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Search,
  X,
  Loader2,
  AlertTriangle,
  KeyRound,
} from "lucide-react";
import { toast } from "sonner";
import { NEW_ENTRY_IMAGE_FIT } from "@/lib/entry";
import { errorMessage, NOTHING_SAVED_MESSAGE } from "@/lib/errors";
import { toJson } from "@/lib/json";
import type { Database, Json, TablesUpdate } from "@/integrations/supabase/types";
import { mustChange } from "@/lib/admin-write";
import { chunk } from "@/lib/batch";
import { copyAlbumPhotos, createEntryAlbum } from "@/lib/entry-album";

type TableName = keyof Database["public"]["Tables"];

/** One column as reported by the get_table_schema_info RPC. */
interface SchemaColumn {
  name: string;
  type: string;
  is_nullable: boolean;
  enum_values: string[] | null;
}

interface SchemaForeignKey {
  column: string;
  foreign_table: string;
}

interface TableSchema {
  columns: SchemaColumn[];
  primary_key: string;
  foreign_keys: SchemaForeignKey[];
}

/**
 * A row of whichever table this screen manages. Its columns are only known
 * at runtime (from the schema RPC), so values are narrowed where they're used.
 */
type CrudRow = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Parses the get_table_schema_info RPC result; null if it isn't a table schema. */
function parseTableSchema(value: Json): TableSchema | null {
  if (!isRecord(value) || typeof value.primary_key !== "string") return null;
  const rawColumns = Array.isArray(value.columns) ? value.columns : [];
  const rawForeignKeys = Array.isArray(value.foreign_keys) ? value.foreign_keys : [];
  const columns: SchemaColumn[] = rawColumns.flatMap((c) =>
    isRecord(c)
      ? [
          {
            name: String(c.name),
            type: String(c.type),
            is_nullable: c.is_nullable === true,
            enum_values: Array.isArray(c.enum_values) ? c.enum_values.map(String) : null,
          },
        ]
      : [],
  );
  const foreign_keys: SchemaForeignKey[] = rawForeignKeys.flatMap((fk) =>
    isRecord(fk) ? [{ column: String(fk.column), foreign_table: String(fk.foreign_table) }] : [],
  );
  return { columns, primary_key: value.primary_key, foreign_keys };
}

/** A form value as JSON for the MetadataEditor; values JSON can't hold become null. */
function toJsonValue(value: unknown): JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return value;
  if (Array.isArray(value)) return value.map(toJsonValue);
  if (isRecord(value)) {
    const out: JsonObject = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) out[key] = toJsonValue(item);
    }
    return out;
  }
  return null;
}

// Shared columns written to a runtime-chosen table. Only called when the live
// schema has these columns; the generated per-table types can't express
// "whichever table this is", so the payload is taken as its Update type.
function softDeletePayload(userId: string, hasStatus: boolean): TablesUpdate<TableName> {
  return {
    deleted_at: new Date().toISOString(),
    deleted_by: userId,
    ...(hasStatus ? { status: "archived" } : {}),
  } as TablesUpdate<TableName>;
}

function statusPayload(
  status: "published" | "draft",
  userId: string,
  hasUpdatedBy: boolean,
): TablesUpdate<TableName> {
  return {
    status,
    ...(hasUpdatedBy ? { updated_by: userId } : {}),
  } as TablesUpdate<TableName>;
}

const CODE_RULES: Record<"slug" | "code" | "codeStrict", string> = {
  slug: "lowercase letters, numbers and hyphens",
  code: "capital letters, numbers and hyphens",
  codeStrict: "capital letters and numbers",
};

/** A text/select control's value: strings and numbers as-is, anything else empty. */
function inputValue(value: unknown): string | number {
  return typeof value === "string" || typeof value === "number" ? value : "";
}

/** A control's value with falsy values shown as "" (what `value || ""` did). */
function textValue(value: unknown): string {
  if (typeof value === "string") return value;
  return typeof value === "number" && value !== 0 ? String(value) : "";
}

// What an admin would type to find a record.
const SEARCH_COLUMNS = [
  "name",
  "code",
  "slug",
  "title",
  "company_name",
  "student_name",
  "batch_year",
  "partner_organization",
  "organization",
  "first_name",
  "last_name",
  "email",
  "employee_code",
  "label",
  "phone",
];

/** The columns the search box looks in; every text column when a table has none of the usual ones. */
function searchColumns(columns: SchemaColumn[]): string[] {
  const text = columns.filter((c) => c.type === "text" || c.type.startsWith("character"));
  const usual = text.filter((c) => SEARCH_COLUMNS.includes(c.name));
  return (usual.length > 0 ? usual : text).map((c) => c.name);
}

const TRAILING_ID_REGEX = /_id$/;
const SEPARATOR_REGEX = /[_-]/g;
const WORD_START_REGEX = /\b\w/g;

function formatLabel(str: string): string {
  return str
    .replace(TRAILING_ID_REGEX, "")
    .replace(SEPARATOR_REGEX, " ")
    .replace(WORD_START_REGEX, (char) => char.toUpperCase());
}

const HIDDEN_GRID_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
  "deleted_at",
  "deleted_by",
  "metadata",
  "bio",
  "description",
  "content",
  "principal_message",
  "featured_at",
  "featured_by",
  "map_url",
];

// Toolbar filter value meaning "column IS NULL" (e.g. top-level menu items).
const NONE_FILTER = "__none__";

const STATUS_STYLES: Record<string, string> = {
  published: "bg-emerald-100 text-emerald-700 border-emerald-300",
  draft: "bg-amber-100 text-amber-700 border-amber-300",
  archived: "bg-rose-100 text-rose-700 border-rose-300",
};

// FK dropdown / cell-label loading falls back to a `name` column by default,
// which not every table has. Tables that need a different (or split) label
// column go here — keep in sync with the actual schema, not guesses.
const FK_LABEL_COLUMNS: Record<string, string> = {
  roles: "code",
  designations: "title",
  staff_posts: "title",
  gallery_albums: "title",
  inquiry_forms: "form_name",
  menu_items: "title",
  pages: "title",
  seo_metadata: "meta_title",
};
const FK_NAME_SPLIT_TABLES = new Set(["user_profiles", "staff_profiles"]);

interface TableFieldConfig {
  // Removes this column from the admin form entirely (still a real DB column,
  // just not editable here) — for a field that turned out not to be worth
  // exposing, without a destructive migration to drop it.
  hidden?: boolean;
  // Boolean/enum fields only: locks the control to global admins and, for
  // enums, narrows the option list to the acting admin's own scope level.
  lockedForNonGlobal?: boolean;
  // With lockedForNonGlobal on scope_type: a college admin may still choose
  // Department, so the record can appear on one of their departments' pages.
  departmentScopeForCollege?: boolean;
  // Boolean fields only: label shown unlocked / locked (falls back to the
  // generic "Toggle Active State" when neither is set).
  booleanLabel?: string;
  lockedLabel?: string;
  // New-record default: prefill with the acting admin's own scope level.
  defaultsToScopeLevel?: boolean;
  // Custom field renderer, dispatched by name in the edit form below.
  render?: "entry-photos";
  // Enum fields only: human-readable option labels keyed by enum value
  // (falls back to formatLabel for any value not listed).
  optionLabels?: Record<string, string>;
  // Renders the field as a dropdown locked to these values — for plain text
  // columns the backend still constrains (DB CHECK constraints, or values the
  // public site branches on). Sources: src/lib/admin-option-sets.ts, which
  // must stay in sync with the live schema.
  options?: AdminOption[];
  // Live-derives this field's value from another field (by name, usually
  // "name") on new records only, using the matching GENERATORS variant below.
  // Stays editable; auto-fill stops the moment the admin types in the field
  // directly, same pattern as AdminLabsPage/AdminSportsPage's own slugify.
  autoGenerateFrom?: { source: string; variant: "slug" | "code" | "codeStrict" };
  // One line of plain-language guidance shown under the field label — for a
  // field whose consequence isn't obvious from its name alone (e.g. which
  // values make an event show up on its own department's page).
  helpText?: string;
  // Moves this field to render immediately after the named field, instead of
  // wherever raw DB column order puts it — for a field whose relevance is
  // decided by another field (e.g. college_id only matters once Scope Type
  // is set), so the two stay visually adjacent.
  renderAfter?: string;
  // Shows this field only while another form field holds one of these values
  // (e.g. facilities.parent_id only matters for a building). While shown it is
  // required; while hidden its value is cleared from the payload.
  visibleWhen?: { field: string; equals: string[] };
  // New-record default for a field with no scope-based default.
  defaultValue?: string;
  // Enum fields only: values withheld from the dropdown (an existing record
  // already holding one keeps it selectable).
  excludeOptions?: string[];
  // Foreign-key fields only: render a searchable combobox instead of a plain
  // <select> (useful for large lookup tables like staff_profiles).
  searchable?: boolean;
}

const CODE_GENERATORS: Record<"slug" | "code" | "codeStrict", (name: string) => string> = {
  slug: toSlug,
  code: toCode,
  codeStrict: toCodeStrict,
};

// Matches each variant's DB format constraint (see code-generator.ts). Used as
// a submit-time safety net: editing an existing record never live auto-fills
// (autoFields starts empty — see initializeForm), so a raw title pasted
// straight into the field would otherwise reach the DB unslugified.
const CODE_VALIDATORS: Record<"slug" | "code" | "codeStrict", RegExp> = {
  slug: /^[a-z0-9]+(-[a-z0-9]+)*$/,
  code: /^[A-Z0-9]+(-[A-Z0-9]+)*$/,
  codeStrict: /^[A-Z0-9]+$/,
};

// _url columns default to the MediaUploader (image) widget, but these hold a
// plain external link rather than uploaded media — pasting a real link fails
// MediaUploader's "does this load as an image" check (colleges, institutes,
// recruiters, trusts all carry a website_url column with this exact shape).
const LINK_URL_COLUMNS = new Set(["website_url"]);

// Columns whose name merely contains "file"/"image" but hold a short plain-
// text label, not an uploaded asset's URL — `downloads.file_type` stores
// values like "pdf", not a file to upload.
const PLAIN_TEXT_FIELD_COLUMNS = new Set(["file_type"]);

// Entry tables (CONTEXT.md: Entry): the Photos section is rendered in place of
// card_photo_url and also owns album_id + has_detail_page, which are therefore
// skipped by the default field renderer.
const ENTRY_PHOTO_FIELDS: Record<string, TableFieldConfig> = {
  card_photo_url: { render: "entry-photos" },
};
const ENTRY_PHOTOS_OWNED_COLUMNS = new Set(["album_id", "has_detail_page", "image_fit"]);

interface TableConfig {
  scope?: {
    // This table IS the scope entity itself — a college/department admin
    // only ever sees their own row, matched by primary key rather than a
    // foreign-key column.
    selfScopeLevel?: "institute" | "college" | "department";
  };
  // Overrides the generic column-based write-permission rule. Return
  // undefined for a given level to fall through to the generic rule.
  // metadata keys that hold a list of short texts and get their own form fields.
  metadataLists?: { key: string; label: string; helpText?: string }[];
  writePermissions?: {
    resolve: (
      level: ScopeLevel,
    ) => Partial<Record<"insert" | "update" | "delete", boolean>> | undefined;
  };
  rowActions?: { resetPassword?: boolean };
  fields?: Record<string, TableFieldConfig>;
  // Columns offered as toolbar filter dropdowns, in this order. Options come
  // from the column itself: FK -> the referenced rows, enum / `options` ->
  // its values, boolean -> Yes/No. A nullable column also gets a "None" choice.
  filters?: string[];
}

// center_id on events / achievements / MoUs: also show the row on that centre's
// dedicated page (Centre of Excellence, NSS / NCC).
const CENTER_LINK_HELP =
  "Optional. Pick a centre (e.g. Centre of Excellence, NSS / NCC) to also show this on that centre's page.";

// Everything AdminCrudManager needs to know about a specific table's quirks,
// in one place, instead of scattered tableId === '...' checks throughout the
// component body.
const TABLE_CONFIGS: Record<string, TableConfig> = {
  colleges: {
    scope: { selfScopeLevel: "college" },
    writePermissions: {
      resolve: (level) => ({ insert: false, update: level === "college", delete: false }),
    },
    fields: {
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
      code: { autoGenerateFrom: { source: "name", variant: "codeStrict" } },
    },
  },
  institutes: {
    scope: { selfScopeLevel: "institute" },
    writePermissions: {
      resolve: (level) =>
        level === "institute" ? { insert: false, update: true, delete: false } : undefined,
    },
    fields: {
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  trusts: {
    fields: {
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  departments: {
    scope: { selfScopeLevel: "department" },
    writePermissions: {
      resolve: (level) =>
        level === "department" ? { insert: false, update: true, delete: false } : undefined,
    },
    fields: {
      code: { autoGenerateFrom: { source: "name", variant: "code" } },
      college_id: {
        helpText:
          "Leave empty for institute-wide administrative or support units (shown under Academics instead of a college).",
      },
      department_type: {
        options: DEPARTMENT_TYPE_OPTIONS,
        helpText:
          "Academic belongs to a college; Administrative and Support can be institute-wide.",
      },
      show_in_menu: {
        lockedForNonGlobal: true,
        booleanLabel: "Show in main menu (Colleges panel)",
        lockedLabel: "Show in main menu (global admin only)",
      },
    },
  },
  courses: {
    metadataLists: [
      {
        key: "highlights",
        label: "Highlights",
        helpText: "Shown on this course's page. Leave empty to hide the section.",
      },
      {
        key: "outcomes",
        label: "Outcomes",
        helpText: "Shown on this course's page. Leave empty to hide the section.",
      },
    ],
    filters: ["degree_level", "department_id"],
    fields: {
      code: { autoGenerateFrom: { source: "name", variant: "code" } },
      // Set automatically from the department in buildPayload.
      is_programme: { hidden: true },
      sort_order: {
        helpText: "Lower numbers appear first on /courses, /admissions, and department pages.",
      },
      department_id: {
        helpText:
          "A course belongs to a department. Leave empty only for a Programme: a broad heading such as B.E. Engineering, listed on the Programmes page.",
      },
      // The degree_level enum's own names ('graduate', 'certificate') mean
      // Postgraduate and Diploma here; this also decides the /courses sections.
      degree_level: {
        optionLabels: {
          undergraduate: "Undergraduate",
          graduate: "Postgraduate",
          certificate: "Diploma",
          doctorate: "Doctorate",
          "Minor/Hons.": "Minor/Hons.",
        },
        helpText: "Decides which section this course appears under on the Programmes page.",
      },
    },
  },
  committees: {
    fields: {
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  committee_members: {
    fields: {
      staff_profile_id: { searchable: true },
    },
  },
  content_categories: {
    fields: {
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  pages: {
    fields: {
      slug: { autoGenerateFrom: { source: "title", variant: "slug" } },
    },
  },
  events: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      scope_type: {
        lockedForNonGlobal: true,
        defaultsToScopeLevel: true,
        departmentScopeForCollege: true,
      },
      college_id: { renderAfter: "scope_type" },
      department_id: { renderAfter: "scope_type" },
      event_type: {
        optionLabels: EVENT_TYPE_LABELS,
        helpText:
          "A department event shows on that department's Departmental Events page and on the sitewide Events page, whatever its type.",
      },
      // Every event happens on campus — not worth an admin field. The column
      // stays (a handful of old rows have a value), just not editable here.
      map_url: { hidden: true },
      center_id: { helpText: CENTER_LINK_HELP },
      sort_order: {
        helpText:
          "Order on the department, club or centre page: lowest number first. Leave 0 to place it after numbered events, newest date first. The sitewide Events page always uses the date.",
      },
      is_featured: {
        lockedForNonGlobal: true,
        booleanLabel: "Feature on homepage (max 8 at once)",
        lockedLabel: "Feature on homepage (global admin only)",
      },
      slug: { autoGenerateFrom: { source: "title", variant: "slug" } },
    },
  },
  facilities: {
    // The generic Tables UI only creates campus/building facilities (it
    // excludes facility_type 'laboratory' below), and those have no
    // department_id — so the generic department_id-based rule in
    // writePermissions would wrongly grant department scope write access
    // it can never actually use (RLS rejects it, surfacing as a raw "row
    // violates row-level security policy" error). College scope is fine:
    // facilities.college_id (see migration
    // 20261017120000_facilities_college_scoping.sql) lets a college admin
    // own a facility outright, and the generic column-based rule already
    // covers that. Institute isn't covered by the generic rule at all, so
    // it needs an explicit grant.
    writePermissions: {
      resolve: (level) =>
        level === "institute"
          ? { insert: true, update: true, delete: true }
          : level === "department"
            ? { insert: false, update: false, delete: false }
            : undefined,
    },
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
      code: { autoGenerateFrom: { source: "name", variant: "code" } },
      category: { options: FACILITY_CATEGORY_OPTIONS },
      // check_facility_fields ties facility_type to its FK: campus needs
      // institute_id (auto-filled, never shown — there is one institute),
      // building needs parent_id, laboratory needs department_id (created
      // on the Labs page). college_id is independent of facility_type —
      // leave it blank for institute-wide shared infrastructure, or set it
      // to make a campus/building facility belong to one college.
      facility_type: {
        defaultValue: "campus",
        excludeOptions: ["laboratory"],
        optionLabels: { campus: "Campus-wide", building: "Building (inside a campus facility)" },
      },
      institute_id: { hidden: true },
      parent_id: { visibleWhen: { field: "facility_type", equals: ["building"] } },
      department_id: { visibleWhen: { field: "facility_type", equals: ["laboratory"] } },
    },
  },
  centers: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  sports: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      category: { options: SPORT_CATEGORY_OPTIONS },
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  achievements: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      image_fit: { defaultValue: NEW_ENTRY_IMAGE_FIT },
      scope_type: {
        lockedForNonGlobal: true,
        defaultsToScopeLevel: true,
        departmentScopeForCollege: true,
      },
      college_id: { renderAfter: "scope_type" },
      category: { options: ACHIEVEMENT_CATEGORY_OPTIONS },
      slug: { autoGenerateFrom: { source: "title", variant: "slug" } },
      center_id: { helpText: CENTER_LINK_HELP },
      department_id: {
        renderAfter: "scope_type",
        helpText:
          "There's no sitewide achievements listing on the public site — a department is required for " +
          "this to show up anywhere other than its own direct URL.",
      },
    },
  },
  student_clubs: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      image_fit: { defaultValue: NEW_ENTRY_IMAGE_FIT },
      slug: { autoGenerateFrom: { source: "name", variant: "slug" } },
    },
  },
  posts: {
    fields: {
      ...ENTRY_PHOTO_FIELDS,
      image_fit: { defaultValue: NEW_ENTRY_IMAGE_FIT },
      slug: { autoGenerateFrom: { source: "title", variant: "slug" } },
      scope_type: { defaultsToScopeLevel: true },
      college_id: { renderAfter: "scope_type" },
      department_id: { renderAfter: "scope_type" },
    },
  },
  gallery_albums: {
    fields: {
      slug: { autoGenerateFrom: { source: "title", variant: "slug" } },
    },
  },
  staff_department_assignments: {
    // Kept by database triggers.
    fields: { staff_active: { hidden: true } },
  },
  user_profiles: {
    rowActions: { resetPassword: true },
  },
  staff_profiles: {
    // No college_id/department_id column here — scope is resolved via the
    // staff_department_assignments join (see RLS on staff_profiles), so the
    // generic column-based rule never matches and everyone but global falls
    // through to read-only. RLS already lets any scoped admin insert, and
    // lets college/department admins write rows assigned to their own scope
    // — mirror that here instead of blocking the UI outright.
    writePermissions: {
      resolve: (level) =>
        level === "college" || level === "department"
          ? { insert: true, update: true, delete: true }
          : undefined,
    },
  },
  designations: {
    fields: {
      category: {
        optionLabels: {
          teaching: "Teaching",
          technical: "Technical / Lab",
          administrative: "Administrative & Library",
          support: "Support (not offered for faculty)",
        },
      },
      is_selectable: { booleanLabel: "Offer in the faculty designation dropdown" },
    },
  },
  staff_posts: {
    fields: {
      is_department_head: { booleanLabel: "Department head (only one holder per department)" },
    },
  },
  downloads: {
    fields: {
      category: { options: DOWNLOAD_CATEGORY_OPTIONS },
    },
  },
  contact_numbers: {
    fields: {
      college_id: {
        helpText:
          "Leave empty for an institute-wide number; pick a college to list it under that college in the footer.",
      },
      label: { helpText: 'Shown before the number, e.g. "Admissions", "Principal Office".' },
      kind: { options: CONTACT_NUMBER_KIND_OPTIONS },
      show_in_footer: { booleanLabel: "Show in website footer" },
    },
  },
  placed_students: {
    fields: {
      sort_order: {
        helpText:
          "Optional manual display order (lowest number appears first). Leave empty to sort automatically by latest batch year and creation date.",
      },
    },
  },
  library_resources: {
    fields: {
      category: { options: LIBRARY_RESOURCE_CATEGORY_OPTIONS },
      website_url: {
        helpText:
          "Full link starting with https:// — opens in a new tab on the Central Library page.",
      },
      access_note: { helpText: 'Optional, e.g. "Login with your college email when off campus".' },
      logo_url: { helpText: "Optional square logo; a book icon is shown otherwise." },
    },
  },
  library_info_items: {
    fields: {
      kind: {
        options: LIBRARY_INFO_KIND_OPTIONS,
        helpText: "Which section of the Central Library page this row appears in.",
      },
      value: {
        helpText:
          'Short right-hand text: hours ("9:00 AM – 6:00 PM"), a figure ("30,000+"), or an email/phone for contacts.',
      },
    },
  },
  mous: {
    // RLS lets trust/institute admins write MoUs of the departments under them,
    // but this table has no trust_id/institute_id for the default rule to see.
    writePermissions: {
      resolve: (level) =>
        level === "trust" || level === "institute"
          ? { insert: true, update: true, delete: true }
          : undefined,
    },
    fields: {
      department_id: {
        helpText:
          "Shows this MoU on the department's own MoUs tab and names the department on the Placement MoUs page. Leave empty only for an institute-wide MoU (global admins and Placement users).",
      },
      // Derived from department_id by the mous_before_write trigger.
      college_id: { hidden: true },
      // Free text from before department_id existed.
      department_name: { hidden: true },
      expiry_date: {
        helpText:
          "After this date the MoU disappears from the website automatically but stays listed here. Move the date forward to show it again. Leave empty if it has no expiry.",
      },
      center_id: { helpText: CENTER_LINK_HELP },
    },
  },
  center_equipment: {
    filters: ["center_id", "status"],
  },
  center_programs: {
    filters: ["center_id", "program_type", "status"],
    fields: {
      program_type: { options: CENTER_PROGRAM_TYPE_OPTIONS },
    },
  },
  center_members: {
    filters: ["center_id", "member_group", "status"],
    fields: {
      member_group: { options: CENTER_MEMBER_GROUP_OPTIONS },
      name: { helpText: "Only needed when no staff profile is picked." },
    },
  },
  menu_items: {
    filters: ["menu_id", "parent_id", "link_type", "menu_type", "status"],
    fields: {
      menu_type: { options: MENU_TYPE_OPTIONS },
    },
  },
  gallery_media: {
    fields: {
      media_type: { options: GALLERY_MEDIA_TYPE_OPTIONS },
    },
  },
};

interface AdminCrudManagerProps {
  tableId: string;
  admin: AdminUser;
  // The actual mounted route, for tables whose list page lives at a custom
  // path (e.g. recruiters at /admin/recruiters) rather than the generic
  // /admin/tables/:tableId. Must match the key used in ROUTE_SECTION_MAP /
  // the page's own isRouteAllowedForUser check, or a section-grant user who
  // the page already let in gets zero write permission here even though
  // RLS (can_write_section) allows the write.
  routePath?: string;
}

// The `pages` row with slug "about" is the only consumer of the AboutPageData
// shape (see src/lib/pages.functions.ts). Its shape check lives in
// src/lib/page-metadata-validation.ts, shared with the dedicated About page
// editor (/admin/page-editors/about) so both save paths validate identically.

export function AdminCrudManager({ tableId, admin, routePath }: AdminCrudManagerProps) {
  const supabase = useMemo(() => createClient(), []);
  // The route picks the table at runtime; get_table_schema_info confirms it
  // exists before anything is queried (schema stays null otherwise).
  const table = tableId as TableName;

  const [schemaLoading, setSchemaLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [mutating, setMutating] = useState(false);
  const uploading = useUploading();

  const [schema, setSchema] = useState<TableSchema | null>(null);
  const [records, setRecords] = useState<CrudRow[]>([]);
  const [recordCount, setRecordCount] = useState(0);

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  // Admin-wide, not events-only: any table with these columns (events,
  // achievements, posts, ...) gets the dropdown — see the toolbar render
  // below, which only shows a filter when the column actually exists.
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [scopeTypeFilter, setScopeTypeFilter] = useState("");
  // Per-table filters from TABLE_CONFIGS[tableId].filters, keyed by column.
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CrudRow | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [formValues, setFormValues] = useState<CrudRow>({});
  // Column names (on a new record only) still being live-derived from their
  // `autoGenerateFrom.source` field; typing directly into one removes it here.
  const [autoFields, setAutoFields] = useState<Set<string>>(new Set());
  // SEO edits waiting to be saved with the record; null when nothing was touched.
  const [seoDraft, setSeoDraft] = useState<SeoDraft | null>(null);
  const [reuseSource, setReuseSource] = useState<ReuseSource | null>(null);
  // Linked records the pickers leave out (draft, archived, trashed), by column.
  const [currentFkOptions, setCurrentFkOptions] = useState<
    Record<string, { value: string; label: string }>
  >({});
  // Keyed by primary key, see getRowId below.
  const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});

  const [fkCache, setFkCache] = useState<Record<string, Record<string, string>>>({});
  const [fkOptions, setFkOptions] = useState<Record<string, { value: string; label: string }[]>>(
    {},
  );
  // Set when the user belongs to exactly one college: college_id is then
  // preassigned and locked. Null means they pick from the list.
  const [lockedCollegeId, setLockedCollegeId] = useState<string | null>(null);
  const [nssNccCenterId, setNssNccCenterId] = useState<string | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 450);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const userScope = useUserScope(admin.roles);

  // The scope_level value to write into scoped-table defaults (scope_type,
  // college_id, ...). Section-only users aren't a scope tier, so their rows
  // default to the scope of the section-role grant itself (e.g. 'college'
  // for a college-scoped Sports Secretary).
  const scopeDefaultLevel =
    userScope.level === "section" ? userScope.sectionScope : userScope.level;

  // Row-level restriction for section-only users: a 'sports' / 'nss_ncc' grant
  // lets RLS write sports-category achievements / sports-type events and/or
  // rows tagged to the NSS / NCC centre. The list, create defaults, and
  // dropdowns mirror that so admins only see and save rows RLS accepts.
  const hasSportsGrant = admin.sections.some((s) => s.code === "sports");
  const hasNssNccGrant = admin.sections.some((s) => s.code === "nss_ncc");
  const isBroadEventEditor =
    userScope.level !== "section" ||
    admin.sections.some((s) => s.code === "campus_life" || s.code === "news_events");
  const isBroadAchievementEditor =
    userScope.level !== "section" || admin.sections.some((s) => s.code === "campus_life");

  const sportsRowFilter =
    tableId === "achievements" && !isBroadAchievementEditor && (hasSportsGrant || hasNssNccGrant)
      ? {
          column: "category",
          value: "sports",
          allowSports: hasSportsGrant,
          allowNssNcc: hasSportsGrant || hasNssNccGrant,
        }
      : tableId === "events" && !isBroadEventEditor && (hasSportsGrant || hasNssNccGrant)
        ? {
            column: "event_type",
            value: "sports",
            allowSports: hasSportsGrant,
            allowNssNcc: hasSportsGrant || hasNssNccGrant,
          }
        : null;

  useEffect(() => {
    async function loadSchema() {
      setSchemaLoading(true);
      try {
        const { data, error } = await supabase.rpc("get_table_schema_info", {
          target_table: tableId,
        });

        if (error) throw error;
        setSchema(parseTableSchema(data));

        setRecords([]);
        setPage(0);
        setSorting([]);
        setSearchQuery("");
        setDepartmentFilter("");
        setScopeTypeFilter("");
        setColumnFilters({});
        setRowSelection({});
      } catch (err) {
        console.error("Failed to load schema:", err);
        toast.error(`Error loading table schema: ${errorMessage(err)}`);
      } finally {
        setSchemaLoading(false);
      }
    }
    loadSchema();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableId]);

  useEffect(() => {
    if (!schema?.foreign_keys || schema.foreign_keys.length === 0) return;
    const foreignKeys = schema.foreign_keys;

    // The colleges a college- or department-level user belongs to; null for
    // everyone else (global admins see every college, trust/institute admins
    // whatever RLS shows them).
    async function resolveOwnCollegeIds(): Promise<string[] | null> {
      if (scopeDefaultLevel === "college" && userScope.collegeIds.length > 0)
        return userScope.collegeIds;
      if (scopeDefaultLevel !== "department" || userScope.departmentIds.length === 0) return null;
      // Signed-in read: the public key can't see a department that is still a draft.
      const { data, error } = await supabase
        .from("departments")
        .select("college_id")
        .in("id", userScope.departmentIds);
      if (error) throw error;
      return Array.from(
        new Set((data ?? []).map((d) => d.college_id).filter((id): id is string => Boolean(id))),
      );
    }

    async function loadFKOptions() {
      const cache: Record<string, Record<string, string>> = {};
      const options: Record<string, { value: string; label: string }[]> = {};
      const hasCollegeFk = foreignKeys.some((fk) => fk.foreign_table === "colleges");
      const ownCollegeIds = hasCollegeFk ? await resolveOwnCollegeIds().catch(() => null) : null;

      await Promise.all(
        foreignKeys.map(async (fk) => {
          try {
            const isNameSplit = FK_NAME_SPLIT_TABLES.has(fk.foreign_table);
            const labelCol = isNameSplit
              ? "first_name"
              : (FK_LABEL_COLUMNS[fk.foreign_table] ?? "name");

            const selectCols = isNameSplit ? "id, first_name, last_name" : `id, ${labelCol}`;

            // Best-effort: exclude soft-deleted/unpublished rows from every
            // FK picker admin-wide (Department, College, Club, Staff,
            // Designation, ...) — most referenced tables carry deleted_at +
            // status per this repo's soft-delete convention, but reference
            // tables like roles/admin_sections don't, so a column-does-not-
            // exist error here just falls back to the unfiltered query
            // rather than breaking the dropdown. See
            // docs/audits/events-achievements-add-flow-2026-10.md #6 — a
            // soft-deleted, archived row was showing up selectable in the
            // Club picker, and 155 of ~233 staff_profiles rows were showing
            // up in every staff picker.
            //
            // "Scoped read colleges" RLS hides a department admin's own college
            // from them (it only matches college-level grants and above), which
            // left this required dropdown empty. College names are public, so
            // scoped users read them anonymously, narrowed to their own below.
            const narrowToOwn = fk.foreign_table === "colleges" ? ownCollegeIds : null;
            // Same for a Placement user tagging a MoU: their section grant gives
            // them no department reads, and the MoU can belong to any department.
            const readPublicly =
              !!narrowToOwn ||
              (tableId === "mous" &&
                fk.foreign_table === "departments" &&
                userScope.level === "section");
            const client = readPublicly ? publicSupabase() : supabase;
            // Like tableId, the referenced table comes from the schema RPC.
            const foreignTable = fk.foreign_table as TableName;
            // The select list is built at runtime, so rows come back untyped
            // and are read as plain records below.
            const fetchRows = async (filtered: boolean) => {
              const base = client.from(foreignTable).select(selectCols);
              const query = filtered
                ? base.is("deleted_at", null).eq("status" as string, "published")
                : base;
              const result = await query.order(labelCol, { ascending: true });
              return { data: result.data as CrudRow[] | null, error: result.error };
            };
            let { data, error } = await fetchRows(true);

            if (error) {
              ({ data, error } = await fetchRows(false));
            }
            if (error) throw error;
            if (data && narrowToOwn) {
              data = data.filter((row) => narrowToOwn.includes(String(row.id)));
            }

            if (data) {
              cache[fk.foreign_table] = {};
              options[fk.foreign_table] = data.map((row) => {
                const id = String(row.id);
                let display = String(row[labelCol] || id);
                if (isNameSplit) {
                  display = `${row.first_name || ""} ${row.last_name || ""}`.trim() || id;
                }
                cache[fk.foreign_table][id] = display;
                return { value: id, label: display };
              });
            }
          } catch (err) {
            console.error(`Failed to load references for ${fk.foreign_table}:`, err);
          }
        }),
      );

      setFkCache(cache);
      setFkOptions(options);
      setLockedCollegeId(ownCollegeIds?.length === 1 ? ownCollegeIds[0] : null);

      if (tableId === "events" || tableId === "achievements") {
        const { data: nssRow } = await publicSupabase()
          .from("centers")
          .select("id")
          .eq("slug", "nss-ncc")
          .is("deleted_at", null)
          .maybeSingle();
        setNssNccCenterId(nssRow?.id ?? null);
      } else {
        setNssNccCenterId(null);
      }
    }

    loadFKOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schema]);

  // The pickers only offer live, published records. When the form already points at another
  // one, look its name up so the field shows it instead of looking empty.
  const missingFkValues = useMemo(() => {
    if (!isModalOpen) return "[]";
    const missing = (schema?.foreign_keys ?? []).flatMap((fk) => {
      const value = formValues[fk.column];
      const options = fkOptions[fk.foreign_table];
      return typeof value === "string" && value && options?.every((o) => o.value !== value)
        ? [[fk.column, fk.foreign_table, value]]
        : [];
    });
    return JSON.stringify(missing);
  }, [isModalOpen, schema, formValues, fkOptions]);

  useEffect(() => {
    const missing = JSON.parse(missingFkValues) as [string, string, string][];
    let cancelled = false;
    Promise.all(
      missing.map(async ([column, foreignTable, value]) => {
        const { data } = await supabase
          .from(foreignTable as TableName)
          .select("*")
          .eq("id" as string, value)
          .maybeSingle();
        const row = data as CrudRow | null;
        const name = !row
          ? null
          : FK_NAME_SPLIT_TABLES.has(foreignTable)
            ? `${row.first_name || ""} ${row.last_name || ""}`.trim()
            : stringOrNull(row[FK_LABEL_COLUMNS[foreignTable] ?? "name"]);
        const state = row?.deleted_at ? "in the trash" : (stringOrNull(row?.status) ?? "hidden");
        const label = name ? `${name} (${state})` : "Current value (you cannot see this record)";
        return [column, { value, label }] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setCurrentFkOptions(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [missingFkValues, supabase]);

  const optionsForFk = (fk: SchemaForeignKey) => {
    const options = fkOptions[fk.foreign_table] ?? [];
    const current = currentFkOptions[fk.column];
    return current && current.value === formValues[fk.column] ? [current, ...options] : options;
  };

  const loadData = async () => {
    if (!schema) return;
    setDataLoading(true);

    try {
      let query = supabase.from(table).select("*", { count: "exact" });

      const cols = schema.columns.map((c) => c.name);

      if (userScope.level !== "global") {
        // A user can hold more than one role grant at the same scope tier
        // (e.g. editor on two colleges) — filter on the full *Ids list, not
        // just the single representative id, so every granted college/
        // department/etc. shows up rather than silently just the first one.
        if (
          userScope.level === "trust" &&
          userScope.trustIds.length > 0 &&
          cols.includes("trust_id")
        ) {
          query = query.in("trust_id", userScope.trustIds);
        } else if (userScope.level === "institute" && userScope.instituteIds.length > 0) {
          const scope = TABLE_CONFIGS[tableId]?.scope;
          if (scope?.selfScopeLevel === "institute") {
            query = query.in("id", userScope.instituteIds);
          } else if (cols.includes("institute_id")) {
            query = query.in("institute_id", userScope.instituteIds);
          }
        } else if (userScope.level === "college" && userScope.collegeIds.length > 0) {
          const scope = TABLE_CONFIGS[tableId]?.scope;
          if (scope?.selfScopeLevel === "college") {
            query = query.in("id", userScope.collegeIds);
          } else if (cols.includes("college_id")) {
            query = query.in("college_id", userScope.collegeIds);
          }
        } else if (userScope.level === "department" && userScope.departmentIds.length > 0) {
          if (TABLE_CONFIGS[tableId]?.scope?.selfScopeLevel === "department") {
            query = query.in("id", userScope.departmentIds);
          } else if (cols.includes("department_id")) {
            query = query.in("department_id", userScope.departmentIds);
          }
        }
      }

      if (sportsRowFilter) {
        if (sportsRowFilter.allowSports && sportsRowFilter.allowNssNcc && nssNccCenterId) {
          query = query.or(
            `${sportsRowFilter.column}.eq.${sportsRowFilter.value},center_id.eq.${nssNccCenterId}`,
          );
        } else if (sportsRowFilter.allowSports) {
          query = query.eq(sportsRowFilter.column, sportsRowFilter.value);
        } else if (sportsRowFilter.allowNssNcc && nssNccCenterId) {
          query = query.eq("center_id" as string, nssNccCenterId);
        }
      }

      // Columns are checked against the live schema (cols) before filtering,
      // so they're passed as plain strings rather than one table's names.
      if (departmentFilter && cols.includes("department_id")) {
        query = query.eq("department_id" as string, departmentFilter);
      }
      if (scopeTypeFilter && cols.includes("scope_type")) {
        query = query.eq("scope_type" as string, scopeTypeFilter);
      }
      for (const [column, value] of Object.entries(columnFilters)) {
        if (!value || !cols.includes(column)) continue;
        query = value === NONE_FILTER ? query.is(column, null) : query.eq(column, value);
      }

      if (cols.includes("deleted_at")) {
        query = query.is("deleted_at", null);
      }

      if (debouncedSearch) {
        const pattern = containsPattern(debouncedSearch);
        const searchable = searchColumns(schema.columns);
        if (searchable.length > 0) {
          query = query.or(searchable.map((column) => `${column}.ilike.${pattern}`).join(","));
        }
      }

      if (sorting.length > 0) {
        const sort = sorting[0];
        query = query.order(sort.id, { ascending: !sort.desc });
      } else {
        if (cols.includes("sort_order")) {
          query = query.order("sort_order", { ascending: true, nullsFirst: false });
          if (tableId === "placed_students") {
            if (cols.includes("batch_year")) {
              query = query.order("batch_year", { ascending: false, nullsFirst: false });
            }
            if (cols.includes("created_at")) {
              query = query.order("created_at", { ascending: false });
            }
          }
        } else if (cols.includes("created_at")) {
          query = query.order("created_at", { ascending: false });
        } else {
          query = query.order(schema.primary_key, { ascending: true });
        }
      }

      const from = page * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, count, error } = await query;
      if (error) throw error;

      setRecords(data || []);
      setRecordCount(count || 0);
    } catch (err) {
      console.error("Error loading data:", err);
      toast.error(`Failed to load records: ${errorMessage(err)}`);
    } finally {
      setDataLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    schema,
    page,
    pageSize,
    sorting,
    debouncedSearch,
    departmentFilter,
    scopeTypeFilter,
    columnFilters,
    userScope,
    nssNccCenterId,
  ]);

  // Bulk actions must only touch rows that are ticked and on screen, so the
  // ticks go whenever the list shows something else.
  useEffect(() => {
    setRowSelection({});
  }, [page, pageSize, sorting, debouncedSearch, departmentFilter, scopeTypeFilter, columnFilters]);

  // Changing a filter mid-list should land back on page 1, same as a new
  // search term does above.
  useEffect(() => {
    setPage(0);
  }, [departmentFilter, scopeTypeFilter, columnFilters]);

  const handleOpenModal = (record: CrudRow | null = null) => {
    if (!schema) return;
    setEditingRecord(record);
    setSeoDraft(null);
    setReuseSource(null);
    const initialValues: CrudRow = {};

    schema.columns.forEach((col) => {
      if (
        col.name === "created_at" ||
        col.name === "updated_at" ||
        col.name === "deleted_at" ||
        col.name === "featured_at" ||
        col.name === "featured_by"
      )
        return;

      if (record) {
        const rawVal = record[col.name];
        if (col.type === "ARRAY") {
          initialValues[col.name] = Array.isArray(rawVal) ? rawVal.join(", ") : (rawVal ?? "");
        } else {
          initialValues[col.name] = rawVal ?? (col.type === "boolean" ? false : "");
        }
      } else {
        if (col.name === "college_id" && scopeDefaultLevel === "college" && userScope.collegeId) {
          initialValues[col.name] = userScope.collegeId;
        } else if (col.name === "college_id" && !col.is_nullable && lockedCollegeId) {
          initialValues[col.name] = lockedCollegeId;
        } else if (
          col.name === "department_id" &&
          scopeDefaultLevel === "department" &&
          userScope.departmentId
        ) {
          initialValues[col.name] = userScope.departmentId;
        } else if (col.name === "trust_id" && scopeDefaultLevel === "trust" && userScope.trustId) {
          initialValues[col.name] = userScope.trustId;
        } else if (
          sportsRowFilter &&
          col.name === sportsRowFilter.column &&
          sportsRowFilter.allowSports
        ) {
          initialValues[col.name] = sportsRowFilter.value;
        } else if (
          sportsRowFilter &&
          col.name === "center_id" &&
          !sportsRowFilter.allowSports &&
          nssNccCenterId
        ) {
          initialValues[col.name] = nssNccCenterId;
        } else if (
          TABLE_CONFIGS[tableId]?.fields?.[col.name]?.defaultsToScopeLevel &&
          userScope.level !== "global"
        ) {
          initialValues[col.name] = scopeDefaultLevel;
        } else if (TABLE_CONFIGS[tableId]?.fields?.[col.name]?.defaultValue) {
          initialValues[col.name] = TABLE_CONFIGS[tableId]!.fields![col.name].defaultValue;
        } else if (col.name === "status") {
          initialValues[col.name] = "published";
        } else if (col.name === "has_detail_page" && tableId !== "sports") {
          // No public detail route exists for sports yet (SportsSection.tsx
          // hardcodes detailHref to null), so it keeps the false default.
          initialValues[col.name] = true;
        } else {
          initialValues[col.name] = col.type === "boolean" ? false : "";
        }
      }
    });

    setFormValues(initialValues);
    setAutoFields(
      record
        ? new Set()
        : new Set(
            Object.entries(TABLE_CONFIGS[tableId]?.fields ?? {})
              .filter(([, cfg]) => cfg.autoGenerateFrom)
              .map(([col]) => col),
          ),
    );
    setIsModalOpen(true);
  };

  const handleFieldChange = (name: string, value: unknown) => {
    setFormValues((prev) => {
      const next = { ...prev, [name]: value };
      if (autoFields.size > 0) {
        for (const [col, cfg] of Object.entries(TABLE_CONFIGS[tableId]?.fields ?? {})) {
          if (cfg.autoGenerateFrom?.source === name && autoFields.has(col)) {
            next[col] = CODE_GENERATORS[cfg.autoGenerateFrom.variant](String(value ?? ""));
          }
        }
      }
      return next;
    });
    // Typing directly into an auto-derived field locks it from further auto-fill.
    if (autoFields.has(name)) {
      setAutoFields((prev) => {
        const next = new Set(prev);
        next.delete(name);
        return next;
      });
    }
  };

  const logAuditAction = async (
    action: "INSERT" | "UPDATE" | "DELETE",
    recordId: string,
    oldValues: CrudRow | null,
    newValues: CrudRow | null,
  ) => {
    await writeAuditLog(supabase, [
      {
        user_id: admin.id,
        action,
        table_name: tableId,
        record_id: recordId,
        old_values: toJson(oldValues || {}),
        new_values: toJson(newValues || {}),
      },
    ]);
  };

  const buildPayload = (activeSchema: TableSchema): CrudRow => {
    const payload: CrudRow = {};

    activeSchema.columns.forEach((col) => {
      if (
        col.name === activeSchema.primary_key ||
        col.name === "created_at" ||
        col.name === "updated_at" ||
        col.name === "deleted_at" ||
        col.name === "created_by" ||
        col.name === "updated_by" ||
        col.name === "featured_at" ||
        col.name === "featured_by"
      ) {
        return;
      }

      const val = formValues[col.name];

      if (col.type === "boolean") {
        payload[col.name] = !!val;
      } else if (col.type.startsWith("integer") || col.type === "numeric") {
        payload[col.name] = val === "" ? null : Number(val);
      } else if (col.name === "metadata" || col.type === "jsonb") {
        if (val === "" || val === null || val === undefined) {
          payload[col.name] = {};
        } else if (typeof val === "string") {
          // A string here means the MetadataEditor's JSON view has
          // unparseable text — block the save with a fixable message
          // instead of JSON.parse's "Unexpected token".
          try {
            payload[col.name] = JSON.parse(val);
          } catch {
            throw new Error(
              `${formatLabel(col.name)} contains invalid JSON — open Additional Fields, switch to the JSON view and fix the highlighted error.`,
            );
          }
        } else {
          payload[col.name] = val;
        }
      } else if (col.type === "ARRAY") {
        payload[col.name] =
          typeof val === "string"
            ? val
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
            : Array.isArray(val)
              ? val
              : [];
      } else {
        payload[col.name] = val === "" ? null : val;
      }
    });

    // album_id belongs to the Photos section, which links the album itself. Sending the
    // form's copy could unlink an album that was just created.
    if (
      Object.values(TABLE_CONFIGS[tableId]?.fields ?? {}).some((f) => f.render === "entry-photos")
    ) {
      delete payload.album_id;
    }

    // Drop values of fields hidden by visibleWhen so a stale pick from a
    // previously chosen type can't reach the CHECK constraint.
    const configuredFields = TABLE_CONFIGS[tableId]?.fields ?? {};
    for (const [name, cfg] of Object.entries(configuredFields)) {
      const rule = cfg.visibleWhen;
      if (rule && name in payload && !rule.equals.includes(String(formValues[rule.field] ?? ""))) {
        payload[name] = null;
      }
    }

    // facilities: institute_id is hidden and filled with the single institute
    // (campus-wide facilities are institute-level, see the facilities config).
    if (tableId === "facilities" && "institute_id" in payload && !payload.institute_id) {
      const institutes = fkOptions["institutes"] ?? [];
      if (institutes.length === 1) {
        payload.institute_id = institutes[0].value;
      } else if (payload.facility_type === "campus") {
        throw new Error(
          "Could not determine the institute for this campus-wide facility. Reload the page and try again.",
        );
      }
    }

    // Keep department_id/college_id consistent with scope_type on any
    // scope-typed table (events, achievements, ...). The DB CHECK
    // constraints reject department_id unless scope_type is 'department',
    // and the form disables these fields to match — but formValues can
    // still hold a value from before the admin changed scope_type, and that
    // stale value would otherwise go straight into the payload. See
    // docs/audits/events-achievements-add-flow-2026-10.md #1/#2.
    if (activeSchema.columns.some((c) => c.name === "scope_type")) {
      if (payload.scope_type !== "department" && "department_id" in payload) {
        payload.department_id = null;
      }
      if (payload.scope_type !== "college" && "college_id" in payload) {
        // Wider scopes (global, trust, institute) have no college. For a department it is
        // derived from the chosen department by the
        // events_before_write/achievements_before_write DB trigger — never
        // set it here, that's exactly how a department ended up paired with
        // an unrelated college in the first place.
        payload.college_id = null;
      }
      // A department record switched back to College scope has no college_id
      // of its own: that was derived from the department.
      if (payload.scope_type === "college" && !payload.college_id && lockedCollegeId) {
        payload.college_id = lockedCollegeId;
      }
    }

    // CONTEXT.md: a Course has a department, a Programme has none. Everything
    // that lists either kind filters on this flag, so it's never hand-set.
    if (tableId === "courses") {
      payload.is_programme = !payload.department_id;
    }

    for (const [col, cfg] of Object.entries(TABLE_CONFIGS[tableId]?.fields ?? {})) {
      if (!cfg.autoGenerateFrom) continue;
      const current = payload[col];
      // Editing an existing record whose code/slug predates the current
      // strict format (e.g. a legacy lowercase course code like
      // "engineering") must not silently rewrite it just because some other
      // field on the same row changed — that mangles the public URL as a
      // side effect of an unrelated edit. Only regenerate when the admin
      // actually touched this field (it differs from what the record
      // already had) or when creating a brand-new record.
      const untouchedOnEdit = !!editingRecord && current === editingRecord[col];
      if (
        !untouchedOnEdit &&
        typeof current === "string" &&
        current !== "" &&
        !CODE_VALIDATORS[cfg.autoGenerateFrom.variant].test(current)
      ) {
        // Keep what was typed, in the allowed format (handleSave says what was stored).
        // Only text with nothing usable in it falls back to the name.
        const generate = CODE_GENERATORS[cfg.autoGenerateFrom.variant];
        payload[col] =
          generate(current) || generate(String(formValues[cfg.autoGenerateFrom.source] ?? ""));
      }
    }

    if (tableId === "pages" && (payload.slug ?? editingRecord?.slug) === "about") {
      const validationError = validateAboutPageMetadata(payload.metadata);
      if (validationError) {
        throw new Error(`Invalid About page content — ${validationError}`);
      }
    }

    return payload;
  };

  // Inserts or updates depending on editingRecord, writing the audit log
  // either way. Returns the row as the database stored it.
  const persistRecord = async (
    activeSchema: TableSchema,
    payload: CrudRow,
  ): Promise<CrudRow | null> => {
    if (editingRecord) {
      const pkVal = String(editingRecord[activeSchema.primary_key]);

      const updated = await saveRecord<CrudRow>(supabase, table, {
        id: pkVal,
        loaded: editingRecord,
        edited: payload,
        stamp: activeSchema.columns.some((c) => c.name === "updated_by")
          ? { updated_by: admin.id }
          : {},
      });

      await logAuditAction("UPDATE", pkVal, editingRecord, updated);
      return updated;
    }

    if (activeSchema.columns.some((c) => c.name === "created_by")) {
      payload.created_by = admin.id;
    }

    // supabase-js can't check .insert() against a union of every table's
    // Insert type (unlike .update()), and the table is only known at runtime.
    // payload comes from the live column list; Postgres and RLS check it.
    const { data: insertedData, error } = await supabase
      .from(table)
      .insert(payload as never)
      .select()
      .single();
    if (error) throw error;

    const inserted: CrudRow | null = insertedData;
    if (inserted) {
      await logAuditAction("INSERT", String(inserted[activeSchema.primary_key]), null, payload);
    }
    return inserted;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schema) return;
    setMutating(true);

    try {
      const payload = buildPayload(schema);
      const oldSeoId = stringOrNull(payload.seo_id);
      // New SEO settings go first, because the record has to point at them.
      if (seoDraft && !oldSeoId) payload.seo_id = await saveSeo(null, seoDraft);
      const newSeoId = oldSeoId ? null : stringOrNull(payload.seo_id);

      let saved: CrudRow | null;
      try {
        saved = await persistRecord(schema, payload);
      } catch (err) {
        if (newSeoId) {
          // Only a leftover row nobody points at, so the admin does not need to know.
          const { error } = await supabase.from("seo_metadata").delete().eq("id", newSeoId);
          if (error) console.error("Could not remove unused SEO settings:", error);
        }
        throw err;
      }

      setIsModalOpen(false);
      const extraErrors: string[] = [];
      if (seoDraft && oldSeoId) {
        await saveSeo(oldSeoId, seoDraft).catch((err) =>
          extraErrors.push(`The SEO settings were not saved. ${errorMessage(err)}`),
        );
      }
      let copiedPhotos = 0;
      if (saved && reuseSource?.albumId) {
        try {
          // Photos added before saving already gave the event its own album.
          const albumId =
            stringOrNull(saved.album_id) ??
            (await createEntryAlbum(
              supabase,
              tableId,
              String(saved[schema.primary_key]),
              String(saved.title ?? ""),
            ));
          copiedPhotos = await copyAlbumPhotos(supabase, reuseSource.albumId, albumId);
        } catch (err) {
          extraErrors.push(
            `The photos of "${reuseSource.title}" were not copied. Open the new event and add them under Photos. ${errorMessage(err)}`,
          );
        }
      }
      loadData();

      // Say so when a typed code or slug was stored differently, so an admin who
      // put it on a flyer or QR code finds out.
      const adjusted = Object.entries(TABLE_CONFIGS[tableId]?.fields ?? {}).flatMap(
        ([col, cfg]) => {
          const typed = formValues[col];
          const stored = saved?.[col];
          return cfg.autoGenerateFrom && typed && stored && typed !== stored
            ? [
                `The ${formatLabel(col).toLowerCase()} was stored as "${stored}", because it can only have ${CODE_RULES[cfg.autoGenerateFrom.variant]}.`,
              ]
            : [];
        },
      );
      const notes = [
        ...adjusted,
        ...(copiedPhotos > 0
          ? [`${copiedPhotos} ${copiedPhotos === 1 ? "photo" : "photos"} copied.`]
          : []),
      ];
      toast.success(["Changes saved.", ...notes].join(" "), {
        duration: adjusted.length > 0 ? 8000 : 3000,
      });
      if (extraErrors.length > 0) {
        toast.error(`The record was saved. ${extraErrors.join(" ")}`, { duration: 10000 });
      }
    } catch (err) {
      console.error("Mutation failed:", err);
      toast.error(errorMessage(err), { duration: 8000 });
      // Opening the record again must show what the other person saved.
      if (err instanceof EditConflictError) loadData();
    } finally {
      setMutating(false);
    }
  };

  // Passed to EntryPhotosEditor as onRequireSave: called when an admin drops
  // a photo onto a brand-new, not-yet-saved record. Validates the form the
  // same way clicking Save would (native required-field UI), then silently
  // inserts the row — the modal stays open and editingRecord switches this
  // form over to update mode for everything after.
  const ensureSaved = async (): Promise<string> => {
    if (!schema) throw new Error("The table schema has not loaded.");
    if (editingRecord) return String(editingRecord[schema.primary_key]);
    if (formRef.current && !formRef.current.reportValidity()) {
      throw new Error("Fill in the required fields above first.");
    }
    const payload = buildPayload(schema);
    // This insert happens before the admin has clicked Create Record — e.g.
    // dropping a photo onto a new record needs somewhere to attach the
    // upload to. Default to draft regardless of the form's chosen status so
    // an abandoned Cancel afterward doesn't leave a published page live on
    // the public site (see docs/audits/events-achievements-add-flow-2026-10.md #7).
    if (schema.columns.some((c) => c.name === "status")) {
      payload.status = "draft";
    }
    const saved = await persistRecord(schema, payload);
    if (!saved) throw new Error("Could not save this record.");
    setEditingRecord(saved);
    loadData();
    return String(saved[schema.primary_key]);
  };

  const handleDelete = async (record: CrudRow) => {
    if (!schema) return;
    const pkVal = String(record[schema.primary_key]);
    const isSoftDelete = schema.columns.some((c) => c.name === "deleted_at");
    const hasStatusCol = schema.columns.some((c) => c.name === "status");

    const confirmed = window.confirm(
      `Are you sure you want to delete this record?${isSoftDelete ? " (This will move it to the bin/soft delete)." : " (This action is permanent)."}`,
    );
    if (!confirmed) return;

    setDataLoading(true);
    try {
      if (isSoftDelete) {
        await mustChange(
          supabase
            .from(table)
            .update(softDeletePayload(admin.id, hasStatusCol))
            .eq(schema.primary_key, pkVal)
            .select(schema.primary_key),
        );

        await logAuditAction("DELETE", pkVal, record, { deleted_at: new Date().toISOString() });
      } else {
        await mustChange(
          supabase.from(table).delete().eq(schema.primary_key, pkVal).select(schema.primary_key),
        );

        await logAuditAction("DELETE", pkVal, record, null);
      }
      loadData();

      toast.success(isSoftDelete ? "Moved to trash." : "Record deleted.", { duration: 3000 });
    } catch (err) {
      console.error("Delete failed:", err);
      toast.error(`Delete failed: ${errorMessage(err)}`);
    } finally {
      setDataLoading(false);
    }
  };

  const handleBulk = async (action: "published" | "draft" | "delete") => {
    if (!schema) return;
    const rows = selectedRows;
    const pk = schema.primary_key;
    const ids = rows.map((r) => String(r[pk]));
    if (ids.length === 0) return;
    const has = (column: string) => schema.columns.some((c) => c.name === column);
    const count = `${ids.length} ${ids.length === 1 ? "record" : "records"}`;
    const softDelete = has("deleted_at");

    if (action === "delete") {
      const confirmed = window.confirm(
        `Are you sure you want to delete ${count}? ${softDelete ? "They will move to the trash." : "This is permanent."}`,
      );
      if (!confirmed) return;
    } else if (rows.every((r) => r.status === action)) {
      toast.info(
        `Nothing changed. The selected ${ids.length === 1 ? "record is" : "records are"} already ${action === "draft" ? "a draft" : "published"}.`,
      );
      return;
    }

    setDataLoading(true);
    const changedIds = new Set<string>();
    try {
      // Long id lists do not fit in one request address.
      for (const batch of chunk(ids)) {
        const { data, error } =
          action === "delete" && !softDelete
            ? await supabase.from(table).delete().in(pk, batch).select()
            : await supabase
                .from(table)
                .update(
                  action === "delete"
                    ? softDeletePayload(admin.id, has("status"))
                    : statusPayload(action, admin.id, has("updated_by")),
                )
                .in(pk, batch)
                .select();
        if (error) throw error;
        for (const row of (data ?? []) as CrudRow[]) changedIds.add(String(row[pk]));
      }
      if (changedIds.size === 0) throw new Error(NOTHING_SAVED_MESSAGE);
      if (changedIds.size < ids.length) {
        toast.error(
          `Only ${changedIds.size} of ${count} were changed. You do not have permission for the others, or they were deleted in the meantime.`,
        );
      } else {
        toast.success(
          action === "published"
            ? `Published ${count}.`
            : action === "draft"
              ? `Set ${count} to draft.`
              : softDelete
                ? `Moved ${count} to trash.`
                : `Permanently deleted ${count}.`,
        );
      }
      setRowSelection({});
    } catch (err) {
      const partly = changedIds.size > 0 ? ` ${changedIds.size} of ${count} were changed.` : "";
      toast.error(
        `${action === "delete" ? "Delete" : "Status change"} failed: ${errorMessage(err)}${partly}`,
      );
    } finally {
      loadData();
    }

    if (changedIds.size === 0) return;
    await writeAuditLog(
      supabase,
      rows
        .filter((row) => changedIds.has(String(row[pk])))
        .map((row) => ({
          user_id: admin.id,
          action: action === "delete" ? ("DELETE" as const) : ("UPDATE" as const),
          table_name: tableId,
          record_id: String(row[pk]),
          old_values: toJson(row),
          new_values:
            action !== "delete"
              ? { status: action, updated_by: admin.id }
              : softDelete
                ? { deleted_at: new Date().toISOString() }
                : null,
        })),
    );
  };

  const handleResetPassword = async (record: CrudRow) => {
    if (!schema) return;
    const pkVal = String(record[schema.primary_key]);

    const confirmed = window.confirm("Send a password reset email to this user?");
    if (!confirmed) return;

    setDataLoading(true);
    try {
      const result = await sendPasswordResetForUser(pkVal);
      if (result.error !== undefined) throw new Error(result.error);
      toast.success(`Password reset email sent to ${result.email}`);
      await logAuditAction("UPDATE", pkVal, null, { action: "password_reset_requested" });
    } catch (err) {
      console.error("Password reset failed:", err);
      toast.error(`Failed to send reset email: ${errorMessage(err)}`);
    } finally {
      setDataLoading(false);
    }
  };

  const writePermissions = useMemo(() => {
    if (userScope.level === "global") return { insert: true, update: true, delete: true };

    const none = { insert: false, update: false, delete: false };

    // A section grant (e.g. `about_us` for /admin/tables/board_members, or
    // `sports` for achievements) unlocks a table that would otherwise be
    // global-only, mirroring the RLS carve-outs in
    // supabase/migrations/*_admin_section_*.sql — this is UI convenience only,
    // RLS is the real backstop either way. A route can carry several codes;
    // any one matching grant unlocks it (sportsRowFilter above narrows the
    // rows themselves where RLS is row-level).
    if (hasRouteSectionGrant(routePath ?? `/admin/tables/${tableId}`, admin.sections))
      return { insert: true, update: true, delete: true };

    if (GLOBAL_ONLY_TABLE_IDS.has(tableId)) return none;

    const override = TABLE_CONFIGS[tableId]?.writePermissions?.resolve(userScope.level);
    if (override) return { ...none, ...override };

    const cols = schema?.columns?.map((c) => c.name) || [];

    if (userScope.level === "trust" && cols.includes("trust_id")) {
      return { insert: true, update: true, delete: true };
    }
    // College scope also covers department-scoped tables: RLS resolves
    // college ownership transitively via departments.college_id for any
    // table that only carries department_id (courses, facilities,
    // achievements, gallery_albums, ... — see
    // supabase/migrations/20260805051746_scope_aware_write_rls.sql).
    if (
      userScope.level === "college" &&
      (cols.includes("college_id") || cols.includes("department_id"))
    ) {
      return { insert: true, update: true, delete: true };
    }
    if (userScope.level === "department" && cols.includes("department_id")) {
      return { insert: true, update: true, delete: true };
    }

    return none;
  }, [userScope, schema, tableId, admin, routePath]);

  const hasWritePermission =
    writePermissions.insert || writePermissions.update || writePermissions.delete;
  const canShowRowActions = writePermissions.update || writePermissions.delete;

  // Form field order, with any `renderAfter` fields spliced in right after
  // the field they name — otherwise identical to raw DB column order.
  const formColumns = useMemo(() => {
    const tableFieldsForOrder = TABLE_CONFIGS[tableId]?.fields;
    if (!tableFieldsForOrder || !schema?.columns) return schema?.columns ?? [];

    const afterMap: Record<string, SchemaColumn[]> = {};
    const rest: SchemaColumn[] = [];
    for (const col of schema.columns) {
      const after = tableFieldsForOrder[col.name]?.renderAfter;
      if (after) {
        (afterMap[after] ??= []).push(col);
      } else {
        rest.push(col);
      }
    }
    if (Object.keys(afterMap).length === 0) return schema.columns;

    const result: SchemaColumn[] = [];
    for (const col of rest) {
      result.push(col);
      if (afterMap[col.name]) result.push(...afterMap[col.name]);
    }
    return result;
  }, [schema?.columns, tableId]);

  const tableColumns = useMemo((): ColumnDef<CrudRow>[] => {
    if (!schema?.columns) return [];

    const colsToDisplay = schema.columns.filter((col) => !HIDDEN_GRID_COLUMNS.includes(col.name));

    const selectionColumn: ColumnDef<CrudRow> = {
      id: "select",
      header: ({ table }: HeaderContext<CrudRow, unknown>) => (
        <input
          type="checkbox"
          checked={table.getIsAllPageRowsSelected()}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
          className="h-4 w-4 rounded border-slate-300 bg-white text-crimson focus:ring-crimson focus:ring-offset-white cursor-pointer"
        />
      ),
      cell: ({ row }: CellContext<CrudRow, unknown>) => (
        <input
          type="checkbox"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          className="h-4 w-4 rounded border-slate-300 bg-white text-crimson focus:ring-crimson focus:ring-offset-white cursor-pointer"
        />
      ),
    };

    const mappedColumns = colsToDisplay.map((col): ColumnDef<CrudRow> => {
      const fk = schema.foreign_keys?.find((f) => f.column === col.name);

      return {
        accessorKey: col.name,
        header: ({ column }: HeaderContext<CrudRow, unknown>) => (
          <button
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="flex items-center gap-1 font-semibold text-slate-600 hover:text-navy text-[11px]"
          >
            <span>{formatLabel(col.name)}</span>
            <ArrowUpDown className="h-3 w-3 opacity-40" />
          </button>
        ),
        cell: ({ getValue }: CellContext<CrudRow, unknown>) => {
          const val = getValue();
          if (val === null || val === undefined) return <span className="text-slate-400">-</span>;

          const fkLabel = fk ? fkCache[fk.foreign_table]?.[String(val)] : undefined;
          if (fkLabel) {
            return (
              <span className="inline-flex items-center rounded bg-slate-50 px-2 py-1 text-xs font-semibold text-crimson border border-slate-200">
                {fkLabel}
              </span>
            );
          }

          if (col.type === "boolean") {
            return val ? (
              <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400 border border-emerald-500/20">
                True
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
                False
              </span>
            );
          }

          if (col.name === "status") {
            return (
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold border ${STATUS_STYLES[String(val)] || "bg-slate-100 text-slate-600 border-slate-200"}`}
              >
                {String(val)}
              </span>
            );
          }

          if (typeof val === "string") {
            const label = TABLE_CONFIGS[tableId]?.fields?.[col.name]?.optionLabels?.[val] ?? val;
            return <span className="truncate max-w-[180px] block">{label}</span>;
          }

          return <span>{String(val)}</span>;
        },
      };
    });

    return canShowRowActions ? [selectionColumn, ...mappedColumns] : mappedColumns;
  }, [schema, fkCache, canShowRowActions, tableId]);

  const reactTable = useReactTable({
    data: records,
    columns: tableColumns,
    // Ticks follow the record, not its position in the list.
    getRowId: (row, index) => String(row[schema?.primary_key ?? "id"] ?? index),
    pageCount: Math.ceil(recordCount / pageSize),
    state: {
      sorting,
      pagination: { pageIndex: page, pageSize },
      rowSelection,
    },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination: true,
    manualSorting: true,
  });

  const selectedRows = reactTable.getSelectedRowModel().flatRows.map((r) => r.original);

  if (schemaLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-crimson" />
          <p className="text-sm text-slate-700">Analyzing schema & references...</p>
        </div>
      </div>
    );
  }

  if (!schema) {
    return (
      <div className="rounded-lg bg-white p-8 text-center border border-slate-200">
        <AlertTriangle className="mx-auto h-12 w-12 text-rose-500" />
        <h3 className="mt-4 text-lg font-bold text-navy">Schema Analysis Error</h3>
        <p className="mt-2 text-sm text-slate-600">
          The requested table <code className="text-rose-600 font-mono">"{tableId}"</code> was not
          found in the public database schema.
        </p>
      </div>
    );
  }

  const scopeTypeColumn = schema.columns.find((c) => c.name === "scope_type");
  const hasDepartmentColumn = schema.columns.some((c) => c.name === "department_id");

  return (
    <div className="space-y-6">
      {/* Title + Search + Add — single compact row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-lg font-bold text-navy truncate">{formatLabel(tableId)}</h1>
          <span className="shrink-0 text-xs text-slate-500">{recordCount} rows</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDepartmentColumn && (
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="rounded border border-slate-200 bg-white py-1.5 pl-2 pr-6 text-xs text-slate-800 focus:border-crimson focus:outline-none"
              title="Filter by department"
            >
              <option value="">All departments</option>
              {fkOptions["departments"]?.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {scopeTypeColumn?.enum_values && (
            <select
              value={scopeTypeFilter}
              onChange={(e) => setScopeTypeFilter(e.target.value)}
              className="rounded border border-slate-200 bg-white py-1.5 pl-2 pr-6 text-xs text-slate-800 focus:border-crimson focus:outline-none"
              title="Filter by scope type"
            >
              <option value="">All scope types</option>
              {scopeTypeColumn.enum_values.map((v) => (
                <option key={v} value={v}>
                  {formatLabel(v)}
                </option>
              ))}
            </select>
          )}

          {(TABLE_CONFIGS[tableId]?.filters ?? []).map((column) => {
            const col = schema.columns.find((c) => c.name === column);
            if (!col) return null;
            const fk = schema.foreign_keys?.find((f) => f.column === column);
            const options: { value: string; label: string }[] = fk
              ? (fkOptions[fk.foreign_table] ?? [])
              : TABLE_CONFIGS[tableId]?.fields?.[column]?.options
                ? TABLE_CONFIGS[tableId]!.fields![column]!.options!
                : col.enum_values
                  ? col.enum_values.map((v) => ({
                      value: v,
                      label:
                        TABLE_CONFIGS[tableId]?.fields?.[column]?.optionLabels?.[v] ??
                        formatLabel(v),
                    }))
                  : col.type === "boolean"
                    ? [
                        { value: "true", label: "Yes" },
                        { value: "false", label: "No" },
                      ]
                    : [];
            const label = formatLabel(column);
            return (
              <select
                key={column}
                value={columnFilters[column] ?? ""}
                onChange={(e) =>
                  setColumnFilters((prev) => ({ ...prev, [column]: e.target.value }))
                }
                className="max-w-[160px] rounded border border-slate-200 bg-white py-1.5 pl-2 pr-6 text-xs text-slate-800 focus:border-crimson focus:outline-none"
                title={`Filter by ${label.toLowerCase()}`}
              >
                <option value="">All {label.toLowerCase()}</option>
                {col.is_nullable && (
                  <option value={NONE_FILTER}>None ({label.toLowerCase()} empty)</option>
                )}
                {options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            );
          })}

          <div className="relative">
            <Search className="absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-44 rounded border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-800 focus:border-crimson focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute top-2 right-2 text-slate-400 hover:text-navy"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {writePermissions.insert ? (
            <button
              onClick={() => handleOpenModal()}
              className="flex items-center gap-1.5 rounded bg-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-crimson/90 transition shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          ) : !hasWritePermission ? (
            <div className="flex items-center gap-1.5 rounded bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-700 border border-amber-200">
              <AlertTriangle className="h-3 w-3" />
              Read-Only
            </div>
          ) : null}
        </div>
      </div>

      {/* Grid Table Container */}
      <div className="relative overflow-hidden rounded-lg bg-white border border-slate-200 shadow-sm">
        {dataLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 z-10">
            <Loader2 className="h-7 w-7 animate-spin text-crimson" />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              {reactTable.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id} className="border-b border-slate-200 bg-slate-50">
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 whitespace-nowrap"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                  {canShowRowActions && (
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-700 w-24" />
                  )}
                </tr>
              ))}
            </thead>
            <tbody>
              {records.length > 0 ? (
                reactTable.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => writePermissions.update && handleOpenModal(row.original)}
                    className={`border-b border-slate-100 transition ${writePermissions.update ? "cursor-pointer hover:bg-crimson/[0.02]" : "hover:bg-slate-50"}`}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-3 py-2 text-xs text-slate-800 max-w-[200px] truncate"
                        onClick={
                          cell.column.id === "select" ? (e) => e.stopPropagation() : undefined
                        }
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                    {canShowRowActions && (
                      <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1 opacity-60 hover:opacity-100 transition">
                          {TABLE_CONFIGS[tableId]?.rowActions?.resetPassword &&
                            writePermissions.update && (
                              <button
                                onClick={() => handleResetPassword(row.original)}
                                className="rounded p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-600 transition"
                                title="Reset password"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                            )}
                          {writePermissions.update && (
                            <button
                              onClick={() => handleOpenModal(row.original)}
                              className="rounded p-1 text-crimson hover:bg-crimson/10 transition"
                              title="Edit"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {writePermissions.delete && (
                            <button
                              onClick={() => handleDelete(row.original)}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 transition"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={tableColumns.length + (canShowRowActions ? 1 : 0)}
                    className="px-3 py-10 text-center text-xs text-slate-500"
                  >
                    No matching records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination — compact */}
        {recordCount > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-xs text-slate-500">
              {page * pageSize + 1}–{Math.min((page + 1) * pageSize, recordCount)} of {recordCount}
            </span>

            <div className="flex items-center gap-3">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(0);
                }}
                className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700 focus:outline-none"
              >
                {[10, 25, 50, 100].map((s) => (
                  <option key={s} value={s}>
                    {s}/page
                  </option>
                ))}
              </select>

              <div className="flex gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:text-navy disabled:opacity-30 transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={(page + 1) * pageSize >= recordCount}
                  className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:text-navy disabled:opacity-30 transition"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Record Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 flex items-center justify-center bg-slate-900/80 p-4 z-50 overflow-y-auto">
          <div className="relative w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-2xl shadow-black/30 transition">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-slate-500 hover:text-navy"
            >
              <X className="h-5 w-5" />
            </button>

            <h2 className="font-display text-xl font-bold text-navy mb-4">
              {editingRecord
                ? "Edit Record Details"
                : `Add New ${formatLabel(tableId).slice(0, -1) || "Record"}`}
            </h2>

            <form
              ref={formRef}
              onSubmit={handleSave}
              className="space-y-4 max-h-[70vh] overflow-y-auto pr-1"
            >
              {!editingRecord && tableId === "events" && isModalOpen && (
                <EventReusePicker
                  supabase={supabase}
                  departments={fkOptions["departments"] ?? []}
                  targetDepartmentId={
                    typeof formValues.department_id === "string" && formValues.department_id
                      ? formValues.department_id
                      : null
                  }
                  onApply={(values, source) => {
                    setReuseSource(source);
                    if (!source) return;
                    setFormValues((prev) => ({ ...prev, ...values }));
                    // Keep the reused slug instead of auto-regenerating it on title change.
                    setAutoFields((prev) => {
                      if (!prev.has("slug")) return prev;
                      const next = new Set(prev);
                      next.delete("slug");
                      return next;
                    });
                  }}
                />
              )}

              {formColumns.map((col) => {
                if (
                  col.name === "created_at" ||
                  col.name === "updated_at" ||
                  col.name === "deleted_at" ||
                  col.name === "created_by" ||
                  col.name === "updated_by" ||
                  col.name === "deleted_by" ||
                  col.name === "featured_at" ||
                  col.name === "featured_by"
                ) {
                  return null;
                }

                if (col.name === schema.primary_key) {
                  if (!editingRecord) return null;
                  return (
                    <div key={col.name} className="space-y-1">
                      <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">
                        {formatLabel(col.name)}
                      </label>
                      <input
                        type="text"
                        value={textValue(formValues[col.name])}
                        readOnly
                        className="w-full rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 focus:outline-none"
                      />
                    </div>
                  );
                }

                const tableFields = TABLE_CONFIGS[tableId]?.fields;
                const usesEntryPhotos =
                  !!tableFields &&
                  Object.values(tableFields).some((f) => f.render === "entry-photos");
                if (usesEntryPhotos && ENTRY_PHOTOS_OWNED_COLUMNS.has(col.name)) return null;
                if (tableFields?.[col.name]?.hidden) return null;
                // Only a global admin may write seo_metadata.
                if (col.name === "seo_id" && userScope.level !== "global") return null;
                const visibleWhen = tableFields?.[col.name]?.visibleWhen;
                if (
                  visibleWhen &&
                  !visibleWhen.equals.includes(String(formValues[visibleWhen.field] ?? ""))
                ) {
                  return null;
                }

                // On scope-typed tables (events, achievements, ...), college_id
                // and department_id are each only meaningful for their own
                // scope_type value (the DB CHECK constraint rejects the other
                // combinations) — hide the irrelevant one entirely instead of
                // showing it disabled, rather than rendering a dead control for
                // a global/trust/institute-scoped record. See
                // docs/audits/events-achievements-add-flow-2026-10.md #1/#2.
                if (col.name === "college_id" || col.name === "department_id") {
                  // Gated on scope_type being explicitly configured (currently
                  // only events/achievements), not merely present on the
                  // table — tables like gallery_albums/posts/homepage_items
                  // also carry scope_type + college_id/department_id but
                  // handle scoping differently and must render as before.
                  const hasConfiguredScopeType = !!tableFields?.scope_type;
                  if (hasConfiguredScopeType) {
                    const scopeTypeVal = formValues.scope_type;
                    if (col.name === "college_id" && scopeTypeVal !== "college") return null;
                    if (col.name === "department_id" && scopeTypeVal !== "department") return null;
                  }
                }

                // jsonb columns (metadata and friends) get the typed key-by-key
                // editor with a raw-JSON toggle, not a bare textarea.
                if (col.name === "metadata" || col.type === "jsonb") {
                  const raw = toJsonValue(formValues[col.name]);
                  // A string here is a half-typed JSON draft: leave it to that view.
                  const metadata: JsonObject | null =
                    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : raw ? null : {};
                  const lists =
                    (col.name === "metadata" && metadata
                      ? TABLE_CONFIGS[tableId]?.metadataLists
                      : undefined) ?? [];
                  return (
                    <div key={col.name} className="space-y-4">
                      {lists.map((list) => (
                        <MetadataListField
                          key={list.key}
                          label={list.label}
                          helpText={list.helpText}
                          value={metadata?.[list.key] ?? null}
                          onChange={(items) =>
                            handleFieldChange(col.name, { ...metadata, [list.key]: items })
                          }
                        />
                      ))}
                      <MetadataEditor
                        value={raw}
                        onChange={(v) => handleFieldChange(col.name, v)}
                        omitKeys={lists.map((list) => list.key)}
                      />
                    </div>
                  );
                }
                if (tableFields?.[col.name]?.render === "entry-photos") {
                  return (
                    <EntryPhotosEditor
                      key={col.name}
                      tableId={tableId}
                      recordId={editingRecord ? String(editingRecord[schema.primary_key]) : null}
                      values={formValues}
                      onChange={handleFieldChange}
                      hasDetailPageField={schema.columns.some((c) => c.name === "has_detail_page")}
                      hasImageFitField={schema.columns.some((c) => c.name === "image_fit")}
                      onRequireSave={ensureSaved}
                      onAlbumLinked={loadData}
                    />
                  );
                }

                const fk = schema.foreign_keys?.find((f) => f.column === col.name);

                return (
                  <div key={col.name} className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center justify-between">
                      <span>{formatLabel(col.name)}</span>
                      {!col.is_nullable && (
                        <span className="text-[10px] text-crimson font-medium font-mono">
                          Required
                        </span>
                      )}
                    </label>
                    {TABLE_CONFIGS[tableId]?.fields?.[col.name]?.helpText && (
                      <p className="text-xs text-slate-500">
                        {TABLE_CONFIGS[tableId]?.fields?.[col.name]?.helpText}
                      </p>
                    )}

                    {col.name === "seo_id" ? (
                      <SeoEditor
                        key={stringOrNull(formValues.seo_id) || "new"}
                        seoId={stringOrNull(formValues.seo_id) || null}
                        onDraftChange={setSeoDraft}
                      />
                    ) : col.type === "boolean" ? (
                      (() => {
                        const fieldConfig = TABLE_CONFIGS[tableId]?.fields?.[col.name];
                        const lockedForNonGlobal =
                          !!fieldConfig?.lockedForNonGlobal && userScope.level !== "global";
                        return (
                          <div className="flex items-center">
                            <input
                              type="checkbox"
                              id={col.name}
                              checked={!!formValues[col.name]}
                              disabled={lockedForNonGlobal}
                              onChange={(e) => handleFieldChange(col.name, e.target.checked)}
                              className="h-4 w-4 rounded border-slate-200 bg-white text-crimson focus:ring-crimson focus:ring-offset-white disabled:opacity-50"
                            />
                            <label htmlFor={col.name} className="ml-2 text-sm text-slate-600">
                              {lockedForNonGlobal
                                ? fieldConfig?.lockedLabel
                                : (fieldConfig?.booleanLabel ?? "Toggle Active State")}
                            </label>
                          </div>
                        );
                      })()
                    ) : LINK_URL_COLUMNS.has(col.name) && col.type === "text" ? (
                      <input
                        type="url"
                        placeholder="https://example.com"
                        value={textValue(formValues[col.name])}
                        onChange={(e) => handleFieldChange(col.name, e.target.value)}
                        required={!col.is_nullable}
                        className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50"
                      />
                    ) : PLAIN_TEXT_FIELD_COLUMNS.has(col.name) && col.type === "text" ? (
                      <input
                        type="text"
                        placeholder="e.g. pdf"
                        value={textValue(formValues[col.name])}
                        onChange={(e) => handleFieldChange(col.name, e.target.value)}
                        required={!col.is_nullable}
                        className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50"
                      />
                    ) : (col.name.endsWith("_url") ||
                        col.name.includes("image") ||
                        col.name.includes("file")) &&
                      col.type === "text" ? (
                      <MediaUploader
                        value={textValue(formValues[col.name])}
                        onChange={(url) => handleFieldChange(col.name, url)}
                        type={
                          col.name.includes("file") || col.name.includes("document")
                            ? "file"
                            : "image"
                        }
                      />
                    ) : fk ? (
                      (() => {
                        // college_id/department_id on a scope-typed table
                        // (events, achievements) never reach this branch
                        // unless they already match the active scope_type —
                        // see the hide check above — so they're always
                        // required here, matching the
                        // events_scope_consistency/achievements_scope_consistency
                        // CHECK constraint.
                        const hasConfiguredScopeType = !!tableFields?.scope_type;
                        const scopeRequiresField =
                          hasConfiguredScopeType &&
                          (col.name === "college_id" || col.name === "department_id");
                        const isFieldRequired =
                          !col.is_nullable ||
                          scopeRequiresField ||
                          !!tableFields?.[col.name]?.visibleWhen;
                        const isFieldDisabled =
                          (col.name === "trust_id" && userScope.level === "trust") ||
                          (col.name === "college_id" && !!lockedCollegeId) ||
                          (col.name === "department_id" && userScope.level === "department");
                        if (tableFields?.[col.name]?.searchable) {
                          return (
                            <SearchableCombobox
                              value={textValue(formValues[col.name])}
                              onChange={(val) => handleFieldChange(col.name, val)}
                              options={optionsForFk(fk)}
                              placeholder={`-- Choose ${formatLabel(fk.foreign_table)} --`}
                              searchPlaceholder={`Search ${formatLabel(fk.foreign_table).toLowerCase()}...`}
                              allowClear={col.is_nullable && !isFieldRequired}
                              required={isFieldRequired}
                              disabled={isFieldDisabled}
                            />
                          );
                        }
                        return (
                          <select
                            value={textValue(formValues[col.name])}
                            onChange={(e) => handleFieldChange(col.name, e.target.value)}
                            required={isFieldRequired}
                            disabled={isFieldDisabled}
                            className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50 disabled:opacity-60"
                          >
                            <option value="">-- Choose {formatLabel(fk.foreign_table)} --</option>
                            {optionsForFk(fk).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        );
                      })()
                    ) : col.name === "status" ? (
                      <select
                        value={textValue(formValues[col.name])}
                        onChange={(e) => handleFieldChange(col.name, e.target.value)}
                        className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none"
                      >
                        {(col.enum_values ?? ["published", "draft", "archived"]).map((v) => (
                          <option key={v} value={v}>
                            {formatLabel(v)}
                          </option>
                        ))}
                      </select>
                    ) : col.type === "USER-DEFINED" && col.enum_values ? (
                      (() => {
                        const enumFieldConfig = TABLE_CONFIGS[tableId]?.fields?.[col.name];
                        const collegeScopeChoice =
                          !!enumFieldConfig?.departmentScopeForCollege &&
                          userScope.level === "college";
                        const lockedToSportsEnum =
                          !!sportsRowFilter &&
                          col.name === sportsRowFilter.column &&
                          sportsRowFilter.allowSports &&
                          (!nssNccCenterId || formValues.center_id !== nssNccCenterId);
                        const lockedScope =
                          (!!enumFieldConfig?.lockedForNonGlobal &&
                            userScope.level !== "global" &&
                            !collegeScopeChoice) ||
                          lockedToSportsEnum;
                        const excluded = enumFieldConfig?.excludeOptions ?? [];
                        const options = lockedToSportsEnum
                          ? [sportsRowFilter!.value]
                          : collegeScopeChoice
                            ? ["college", "department"]
                            : lockedScope
                              ? [scopeDefaultLevel ?? userScope.level]
                              : col.enum_values.filter(
                                  (v) => !excluded.includes(v) || v === formValues[col.name],
                                );
                        return (
                          <select
                            value={textValue(formValues[col.name])}
                            onChange={(e) => handleFieldChange(col.name, e.target.value)}
                            required={!col.is_nullable}
                            disabled={lockedScope}
                            className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none disabled:opacity-60"
                          >
                            <option value="">-- Select --</option>
                            {options.map((v) => (
                              <option key={v} value={v}>
                                {enumFieldConfig?.optionLabels?.[v] ?? formatLabel(v)}
                              </option>
                            ))}
                          </select>
                        );
                      })()
                    ) : tableFields?.[col.name]?.options ? (
                      (() => {
                        // Text columns constrained by a CHECK constraint or by
                        // what the public site renders — offered as a locked
                        // dropdown so admins never have to know the codes.
                        // A row-level section filter (sportsRowFilter) locks
                        // its column to the one value RLS will accept.
                        const lockedToRowFilter =
                          !!sportsRowFilter &&
                          col.name === sportsRowFilter.column &&
                          sportsRowFilter.allowSports &&
                          (!nssNccCenterId || formValues.center_id !== nssNccCenterId);
                        const options = lockedToRowFilter
                          ? tableFields![col.name]!.options!.filter(
                              (o) => o.value === sportsRowFilter!.value,
                            )
                          : tableFields![col.name]!.options!;
                        const current = textValue(formValues[col.name]);
                        // Keep a value that predates this dropdown (or was
                        // since removed from the list) selectable instead of
                        // silently blanking it on save.
                        const list =
                          !current || options.some((o) => o.value === current)
                            ? options
                            : [{ value: current, label: formatLabel(current) }, ...options];
                        return (
                          <select
                            value={current ?? ""}
                            onChange={(e) => handleFieldChange(col.name, e.target.value)}
                            required={!col.is_nullable}
                            disabled={lockedToRowFilter}
                            className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50 disabled:opacity-60"
                          >
                            <option value="">
                              {col.is_nullable ? "-- None --" : "-- Select --"}
                            </option>
                            {list.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        );
                      })()
                    ) : col.name === "description" ||
                      col.name === "bio" ||
                      col.name === "content" ||
                      col.name === "principal_message" ? (
                      <textarea
                        value={textValue(formValues[col.name])}
                        onChange={(e) => handleFieldChange(col.name, e.target.value)}
                        required={!col.is_nullable}
                        rows={col.name === "principal_message" ? 6 : 3}
                        className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50"
                      />
                    ) : col.type.startsWith("timestamp") || col.type === "date" ? (
                      <input
                        type="date"
                        value={textValue(formValues[col.name]).split("T")[0]}
                        onChange={(e) => handleFieldChange(col.name, e.target.value)}
                        required={!col.is_nullable}
                        className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none"
                      />
                    ) : (
                      <div className="space-y-1 w-full">
                        <input
                          type={
                            col.type.startsWith("integer") || col.type === "numeric"
                              ? "number"
                              : "text"
                          }
                          placeholder={
                            col.type === "ARRAY" ? "e.g. news, engineering, academic" : ""
                          }
                          value={inputValue(formValues[col.name])}
                          onChange={(e) => handleFieldChange(col.name, e.target.value)}
                          // An empty list is a valid value for a NOT NULL array
                          // column (they default to '{}'), so it is never required.
                          required={!col.is_nullable && col.type !== "ARRAY"}
                          className="w-full rounded border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson/50"
                        />
                        {col.type === "ARRAY" && (
                          <p className="text-[10px] text-slate-500 font-medium">
                            Enter multiple tags separated by commas.
                          </p>
                        )}
                        {autoFields.has(col.name) && (
                          <p className="text-[10px] text-slate-500 font-medium">
                            Auto-generated from{" "}
                            {TABLE_CONFIGS[tableId]?.fields?.[col.name]?.autoGenerateFrom?.source} —
                            edit to override.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-navy hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={mutating || uploading}
                  className="flex items-center gap-2 rounded bg-crimson px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-crimson/20 hover:bg-crimson/90 disabled:opacity-50 transition"
                >
                  {(mutating || uploading) && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {uploading ? "Uploading..." : editingRecord ? "Save Changes" : "Create Record"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Bulk Action Bar */}
      {canShowRowActions && selectedRows.length > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-crimson/35 bg-white p-4 shadow-2xl shadow-black/30 animate-in slide-in-from-bottom duration-300">
          <div className="text-xs font-semibold text-slate-600">
            Selected <span className="text-crimson font-bold">{selectedRows.length}</span>{" "}
            {selectedRows.length === 1 ? "row" : "rows"}
          </div>

          <div className="h-4 w-px border-slate-200" />

          <div className="flex gap-2">
            {writePermissions.update && schema.columns.some((c) => c.name === "status") && (
              <>
                <button
                  onClick={() => handleBulk("published")}
                  className="rounded bg-emerald-100 px-2.5 py-1.5 text-xs font-bold text-emerald-700 border border-emerald-300 hover:bg-emerald-200 transition"
                >
                  Publish
                </button>
                <button
                  onClick={() => handleBulk("draft")}
                  className="rounded bg-amber-100 px-2.5 py-1.5 text-xs font-bold text-amber-700 border border-amber-300 hover:bg-amber-200 transition"
                >
                  Draft
                </button>
              </>
            )}

            {writePermissions.delete && (
              <button
                onClick={() => handleBulk("delete")}
                className="rounded bg-rose-100 px-2.5 py-1.5 text-xs font-bold text-rose-700 border border-rose-300 hover:bg-rose-200 transition"
              >
                Bulk Delete
              </button>
            )}

            <button
              onClick={() => setRowSelection({})}
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-navy transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
