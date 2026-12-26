import {
  Award,
  BookOpen,
  Briefcase,
  Building,
  Calendar,
  FileText,
  FolderOpen,
  Globe,
  GraduationCap,
  Handshake,
  Image as ImageIcon,
  KeyRound,
  Mail,
  Menu,
  Phone,
  Trophy,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Database } from "@/integrations/supabase/types";

type TableName = keyof Database["public"]["Tables"];
export type TrashRow = Record<string, unknown>;

/** id → display name, for rows that only point at the thing they belong to. */
export interface TrashNames {
  staff: Map<string, string>;
  departments: Map<string, string>;
  albums: Map<string, string>;
  users: Map<string, string>;
  roles: Map<string, string>;
  sections: Map<string, string>;
}

export interface TrashKind {
  section: TrashSection;
  one: string;
  many: string;
  icon: LucideIcon;
  /** Columns to read besides id, deleted_at and deleted_by. */
  columns: string;
  label: (row: TrashRow, names: TrashNames) => string | null;
  detail?: (row: TrashRow, names: TrashNames) => string | null;
  image?: string;
  /**
   * Which item names a deletion that removed several kinds at once: deleting an
   * event also deletes its album and photos, so the event leads. Default 2.
   */
  lead?: 0 | 1 | 2;
  /** False when the table has no published/archived status to put back. */
  publishOnRestore?: false;
}

/** Same groups, in the same order, as the admin sidebar. */
export const TRASH_SECTIONS = [
  "Academics",
  "Admissions",
  "Staff & Faculty",
  "Website CMS",
  "Campus Life",
  "System",
] as const;
export type TrashSection = (typeof TRASH_SECTIONS)[number];

export function text(row: TrashRow, key: string): string | null {
  const value = row[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const col = (key: string) => (row: TrashRow) => text(row, key);
const words = (key: string) => (row: TrashRow) => {
  const value = text(row, key)?.replace(/[_-]+/g, " ");
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : null;
};
const ref = (names: Map<string, string>, row: TrashRow, key: string) =>
  names.get(text(row, key) ?? "") ?? null;
const join = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ") || null;

export const TRASH_KINDS = {
  // Academics
  trusts: {
    section: "Academics",
    one: "Trust",
    many: "Trusts",
    icon: Building,
    columns: "name",
    label: col("name"),
  },
  institutes: {
    section: "Academics",
    one: "Institute",
    many: "Institutes",
    icon: Building,
    columns: "name",
    label: col("name"),
  },
  colleges: {
    section: "Academics",
    one: "College",
    many: "Colleges",
    icon: Building,
    columns: "name",
    label: col("name"),
  },
  departments: {
    section: "Academics",
    one: "Department",
    many: "Departments",
    icon: BookOpen,
    columns: "name,code",
    label: col("name"),
    detail: col("code"),
  },
  courses: {
    section: "Academics",
    one: "Course",
    many: "Courses",
    icon: BookOpen,
    columns: "name,code",
    label: col("name"),
    detail: col("code"),
  },
  facilities: {
    section: "Academics",
    one: "Facility",
    many: "Facilities",
    icon: Building,
    columns: "name,card_photo_url,department_id",
    label: col("name"),
    detail: (r, n) => ref(n.departments, r, "department_id"),
    image: "card_photo_url",
  },
  // Admissions
  scholarships: {
    section: "Admissions",
    one: "Scholarship",
    many: "Scholarships",
    icon: GraduationCap,
    columns: "name,provider",
    label: col("name"),
    detail: col("provider"),
  },
  // Staff & Faculty
  staff_profiles: {
    section: "Staff & Faculty",
    one: "Staff profile",
    many: "Staff profiles",
    icon: User,
    columns: "designation,photo_url",
    label: (r, n) => ref(n.staff, r, "id"),
    detail: col("designation"),
    image: "photo_url",
  },
  staff_department_assignments: {
    section: "Staff & Faculty",
    one: "Department assignment",
    many: "Department assignments",
    icon: Users,
    columns: "staff_id,department_id",
    label: (r, n) => ref(n.staff, r, "staff_id"),
    detail: (r, n) => ref(n.departments, r, "department_id"),
    lead: 1,
  },
  staff_achievements: {
    section: "Staff & Faculty",
    one: "Staff achievement",
    many: "Staff achievements",
    icon: Award,
    columns: "title,type,staff_id",
    label: col("title"),
    detail: (r, n) => join(ref(n.staff, r, "staff_id"), words("type")(r)?.toLowerCase() ?? null),
    lead: 1,
    publishOnRestore: false,
  },
  staff_work_experience: {
    section: "Staff & Faculty",
    one: "Work experience entry",
    many: "Work experience entries",
    icon: Briefcase,
    columns: "position,organization,staff_id",
    label: (r) => join(text(r, "position"), text(r, "organization")),
    detail: (r, n) => ref(n.staff, r, "staff_id"),
    lead: 1,
    publishOnRestore: false,
  },
  designations: {
    section: "Staff & Faculty",
    one: "Designation",
    many: "Designations",
    icon: Briefcase,
    columns: "title",
    label: col("title"),
  },
  staff_posts: {
    section: "Staff & Faculty",
    one: "Staff post",
    many: "Staff posts",
    icon: Briefcase,
    columns: "title",
    label: col("title"),
  },
  // Website CMS
  homepage_items: {
    section: "Website CMS",
    one: "Homepage item",
    many: "Homepage items",
    icon: Globe,
    columns: "title,item_type,image_url",
    label: col("title"),
    detail: words("item_type"),
    image: "image_url",
  },
  pages: {
    section: "Website CMS",
    one: "Page",
    many: "Pages",
    icon: FileText,
    columns: "title,slug",
    label: col("title"),
    detail: col("slug"),
  },
  seo_metadata: {
    section: "Website CMS",
    one: "SEO entry",
    many: "SEO entries",
    icon: Globe,
    columns: "meta_title,canonical_url",
    label: col("meta_title"),
    detail: col("canonical_url"),
    lead: 0,
  },
  menus: {
    section: "Website CMS",
    one: "Menu",
    many: "Menus",
    icon: Menu,
    columns: "name",
    label: col("name"),
  },
  menu_items: {
    section: "Website CMS",
    one: "Menu item",
    many: "Menu items",
    icon: Menu,
    columns: "title,url",
    label: col("title"),
    detail: col("url"),
    lead: 1,
  },
  contact_numbers: {
    section: "Website CMS",
    one: "Contact number",
    many: "Contact numbers",
    icon: Phone,
    columns: "label,phone",
    label: col("label"),
    detail: col("phone"),
  },
  posts: {
    section: "Website CMS",
    one: "News post",
    many: "News posts",
    icon: FileText,
    columns: "title,card_photo_url",
    label: col("title"),
    image: "card_photo_url",
  },
  content_categories: {
    section: "Website CMS",
    one: "News category",
    many: "News categories",
    icon: FolderOpen,
    columns: "name",
    label: col("name"),
  },
  placement_cells: {
    section: "Website CMS",
    one: "Placement cell",
    many: "Placement cells",
    icon: Handshake,
    columns: "college_code,officer_name,officer_photo_url",
    label: (r) => join(text(r, "college_code"), text(r, "officer_name")),
    image: "officer_photo_url",
  },
  recruiters: {
    section: "Website CMS",
    one: "Recruiter",
    many: "Recruiters",
    icon: Handshake,
    columns: "company_name,logo_url",
    label: col("company_name"),
    image: "logo_url",
  },
  placed_students: {
    section: "Website CMS",
    one: "Placed student",
    many: "Placed students",
    icon: GraduationCap,
    columns: "student_name,company_name,photo_url",
    label: col("student_name"),
    detail: col("company_name"),
    image: "photo_url",
  },
  board_members: {
    section: "Website CMS",
    one: "Board member",
    many: "Board members",
    icon: User,
    columns: "name,designation,photo_url",
    label: col("name"),
    detail: col("designation"),
    image: "photo_url",
  },
  principal_messages: {
    section: "Website CMS",
    one: "Principal message",
    many: "Principal messages",
    icon: FileText,
    columns: "name,title,photo_url",
    label: col("name"),
    detail: col("title"),
    image: "photo_url",
  },
  committees: {
    section: "Website CMS",
    one: "Committee",
    many: "Committees",
    icon: Users,
    columns: "name",
    label: col("name"),
  },
  committee_members: {
    section: "Website CMS",
    one: "Committee member",
    many: "Committee members",
    icon: User,
    columns: "name,position",
    label: col("name"),
    detail: col("position"),
    lead: 1,
  },
  accreditations: {
    section: "Website CMS",
    one: "Accreditation",
    many: "Accreditations",
    icon: Award,
    columns: "organization,value",
    label: col("organization"),
    detail: col("value"),
  },
  downloads: {
    section: "Website CMS",
    one: "Download",
    many: "Downloads",
    icon: FileText,
    columns: "title,category",
    label: col("title"),
    detail: words("category"),
  },
  media_folders: {
    section: "Website CMS",
    one: "Media folder",
    many: "Media folders",
    icon: FolderOpen,
    columns: "name",
    label: col("name"),
  },
  media_files: {
    section: "Website CMS",
    one: "Media file",
    many: "Media files",
    icon: ImageIcon,
    columns: "filename,mime_type",
    label: col("filename"),
    detail: col("mime_type"),
    lead: 1,
  },
  // Campus Life
  events: {
    section: "Campus Life",
    one: "Event",
    many: "Events",
    icon: Calendar,
    columns: "title,card_photo_url,department_id",
    label: col("title"),
    detail: (r, n) => ref(n.departments, r, "department_id"),
    image: "card_photo_url",
  },
  sports: {
    section: "Campus Life",
    one: "Sport",
    many: "Sports",
    icon: Trophy,
    columns: "name,card_photo_url",
    label: col("name"),
    image: "card_photo_url",
  },
  achievements: {
    section: "Campus Life",
    one: "Achievement",
    many: "Achievements",
    icon: Award,
    columns: "title,card_photo_url,department_id",
    label: col("title"),
    detail: (r, n) => ref(n.departments, r, "department_id"),
    image: "card_photo_url",
  },
  gallery_albums: {
    section: "Campus Life",
    one: "Album",
    many: "Albums",
    icon: FolderOpen,
    columns: "title,cover_image_url",
    label: col("title"),
    image: "cover_image_url",
    lead: 1,
  },
  gallery_media: {
    section: "Campus Life",
    one: "Photo",
    many: "Photos",
    icon: ImageIcon,
    columns: "caption,url,media_type,album_id",
    label: (r, n) => {
      const album = ref(n.albums, r, "album_id");
      return text(r, "caption") ?? (album ? `Photo from ${album}` : null);
    },
    detail: (r, n) => (text(r, "caption") ? ref(n.albums, r, "album_id") : null),
    image: "url",
    lead: 0,
  },
  student_clubs: {
    section: "Campus Life",
    one: "Student club",
    many: "Student clubs",
    icon: Users,
    columns: "name,logo_url",
    label: col("name"),
    image: "logo_url",
  },
  centers: {
    section: "Campus Life",
    one: "Society or centre",
    many: "Societies and centres",
    icon: Users,
    columns: "name,card_photo_url",
    label: col("name"),
    image: "card_photo_url",
  },
  center_equipment: {
    section: "Campus Life",
    one: "Centre equipment",
    many: "Centre equipment",
    icon: Building,
    columns: "name,image_url",
    label: col("name"),
    image: "image_url",
    lead: 1,
  },
  center_programs: {
    section: "Campus Life",
    one: "Centre programme",
    many: "Centre programmes",
    icon: BookOpen,
    columns: "title",
    label: col("title"),
    lead: 1,
  },
  center_members: {
    section: "Campus Life",
    one: "Centre member",
    many: "Centre members",
    icon: User,
    columns: "name,role,staff_id,photo_url",
    label: (r, n) => text(r, "name") ?? ref(n.staff, r, "staff_id"),
    detail: col("role"),
    image: "photo_url",
    lead: 1,
  },
  mous: {
    section: "Campus Life",
    one: "MoU",
    many: "MoUs",
    icon: Handshake,
    columns: "partner_organization,logo_url,department_id",
    label: col("partner_organization"),
    detail: (r, n) => ref(n.departments, r, "department_id"),
    image: "logo_url",
  },
  library_resources: {
    section: "Campus Life",
    one: "Library resource",
    many: "Library resources",
    icon: BookOpen,
    columns: "name,publisher,logo_url",
    label: col("name"),
    detail: col("publisher"),
    image: "logo_url",
  },
  library_info_items: {
    section: "Campus Life",
    one: "Library info item",
    many: "Library info items",
    icon: BookOpen,
    columns: "title,value",
    label: col("title"),
    detail: col("value"),
  },
  // System
  inquiry_forms: {
    section: "System",
    one: "Inquiry form",
    many: "Inquiry forms",
    icon: Mail,
    columns: "form_name",
    label: col("form_name"),
  },
  inquiry_submissions: {
    section: "System",
    one: "Inquiry",
    many: "Inquiries",
    icon: Mail,
    columns: "reference_number",
    label: col("reference_number"),
    // Its status is a submission_status (new, read…), which has no "published".
    publishOnRestore: false,
  },
  user_profiles: {
    section: "System",
    one: "User",
    many: "Users",
    icon: User,
    columns: "avatar_url",
    label: (r, n) => ref(n.users, r, "id"),
    image: "avatar_url",
  },
  user_roles: {
    section: "System",
    one: "User role",
    many: "User roles",
    icon: KeyRound,
    columns: "user_id,role_id,department_id",
    label: (r, n) => ref(n.users, r, "user_id"),
    detail: (r, n) => join(ref(n.roles, r, "role_id"), ref(n.departments, r, "department_id")),
    lead: 1,
  },
  user_section_grants: {
    section: "System",
    one: "Section access",
    many: "Section access",
    icon: KeyRound,
    columns: "user_id,section_id",
    label: (r, n) => ref(n.users, r, "user_id"),
    detail: (r, n) => ref(n.sections, r, "section_id"),
    lead: 0,
  },
  roles: {
    section: "System",
    one: "Role",
    many: "Roles",
    icon: KeyRound,
    columns: "name",
    label: col("name"),
  },
  admin_sections: {
    section: "System",
    one: "Admin section",
    many: "Admin sections",
    icon: KeyRound,
    columns: "name",
    label: col("name"),
  },
} satisfies Partial<Record<TableName, TrashKind>>;

export type TrashTable = keyof typeof TRASH_KINDS;
export const TRASH_TABLES = Object.keys(TRASH_KINDS) as TrashTable[];
export const trashKind = (table: TrashTable): TrashKind => TRASH_KINDS[table];

export interface TrashItem {
  key: string;
  id: string;
  table: TrashTable;
  label: string;
  detail: string | null;
  image: string | null;
  deletedAt: number;
  deletedBy: string | null;
}

/** Everything one person removed in one go. */
export interface Deletion {
  key: string;
  at: number;
  by: string | null;
  items: TrashItem[];
}

/**
 * Deleting an event also deletes its album and photos a moment later, and a bulk
 * delete stamps many rows at once. Rows by the same person less than this far
 * apart are one deletion.
 */
const SAME_DELETION_MS = 3000;

export function groupDeletions(items: TrashItem[]): Deletion[] {
  const byPerson = new Map<string, TrashItem[]>();
  for (const item of items) {
    // Rows with no recorded person come from database scripts and album edits; the
    // same time rule still holds for them.
    const person = item.deletedBy ?? "";
    const list = byPerson.get(person);
    if (list) list.push(item);
    else byPerson.set(person, [item]);
  }

  const deletions: Deletion[] = [];
  for (const list of byPerson.values()) {
    list.sort((a, b) => b.deletedAt - a.deletedAt);
    let current: Deletion | null = null;
    let last = 0;
    for (const item of list) {
      if (!current || last - item.deletedAt > SAME_DELETION_MS) {
        current = { key: item.key, at: item.deletedAt, by: item.deletedBy, items: [] };
        deletions.push(current);
      }
      current.items.push(item);
      last = item.deletedAt;
    }
  }
  for (const d of deletions) {
    d.items.sort((a, b) => (trashKind(b.table).lead ?? 2) - (trashKind(a.table).lead ?? 2));
  }
  return deletions.sort((a, b) => b.at - a.at);
}

/** "Staff profile" → "staff profile", leaving "SEO entry" and "MoU" alone. */
export const midSentence = (name: string) =>
  /^[A-Z][^A-Z]*$/.test(name) ? name.toLowerCase() : name;

export function countOf(table: TrashTable, n: number): string {
  const kind = trashKind(table);
  return `${n.toLocaleString("en-IN")} ${midSentence(n === 1 ? kind.one : kind.many)}`;
}

/** Title and one-line summary for a deletion, led by its most important item. */
export function describeDeletion(d: Deletion): { title: string; summary: string } {
  const lead = d.items[0];
  const counts = new Map<TrashTable, number>();
  for (const item of d.items) counts.set(item.table, (counts.get(item.table) ?? 0) + 1);
  const leadCount = counts.get(lead.table) ?? 1;
  counts.delete(lead.table);
  const rest = [...counts].map(([table, n]) => countOf(table, n));
  const withRest = rest.length
    ? `with ${rest.length > 1 ? `${rest.slice(0, -1).join(", ")} and ${rest.at(-1)}` : rest[0]}`
    : "";

  if (leadCount === 1) {
    return {
      title: lead.label,
      summary: [trashKind(lead.table).one, lead.detail, withRest].filter(Boolean).join(" · "),
    };
  }
  const labels = [...new Set(d.items.filter((i) => i.table === lead.table).map((i) => i.label))];
  const shown = labels.slice(0, 3);
  const more = labels.length - shown.length;
  return {
    title: countOf(lead.table, leadCount),
    summary: [shown.join(", ") + (more > 0 ? ` and ${more} more` : ""), withRest]
      .filter(Boolean)
      .join(" · "),
  };
}
