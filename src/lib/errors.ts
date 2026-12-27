type ErrorFields = { message?: unknown; code?: unknown; details?: unknown };

const NO_PERMISSION =
  "Nothing was saved. You do not have permission to change this, or it was deleted in the meantime. Reload the page, and ask a global admin if you need access.";

// Postgres: Key (department_id, slug)=(…, annual-day) already exists.
const DUPLICATE_KEY_REGEX = /^Key \((.+)\)=\((.+)\) already exists/;
const NULL_COLUMN_REGEX = /null value in column "([^"]+)"/;
const COLUMN_SEPARATOR_REGEX = /_/g;

// Rules the database checks, by constraint name, in the words of the form.
const RULE_MESSAGES: Record<string, string> = {
  event_date_check: "The end date is before the start date. Correct the dates and try again.",
  staff_work_experience_end_after_start:
    "The end date is before the start date. Correct the dates and try again.",
  staff_work_experience_start_not_future:
    "The start date is in the future. Correct it and try again.",
  menu_item_url_check: "Add the address the link should open, such as /courses, and try again.",
  center_parent_check: "Choose the college this centre belongs to and try again.",
  center_members_person_check: "Choose a staff member or type a name and try again.",
  center_equipment_quantity_check: "The quantity cannot be less than 0.",
  slug_format:
    "The slug can only have small letters, numbers and single hyphens between them, such as annual-day.",
  code_format: "The code can only have letters and numbers, without spaces or hyphens.",
};
const CHECK_NAME_REGEX = /violates check constraint "([^"]+)"/;

const words = (column: string) => column.replace(/_id$/, "").replace(COLUMN_SEPARATOR_REGEX, " ");

/** Plain words for the common database errors; null when the message is already readable. */
function databaseMessage(message: string, code: unknown, details: unknown): string | null {
  if (message.includes("staff_assignments_dept_muster_unique")) {
    return "Nothing was saved. This muster number already belongs to another active staff member in that department.";
  }
  if (message.includes("unique_faculty_dept")) {
    return "Nothing was saved. This person is already in that department.";
  }
  if (message.startsWith("duplicate key value")) {
    const match = typeof details === "string" ? DUPLICATE_KEY_REGEX.exec(details) : null;
    const column = match?.[1].split(", ").at(-1);
    const value = match?.[2].split(", ").at(-1);
    return column && value && !column.includes("(")
      ? `Nothing was saved. Another record already uses the ${words(column)} "${value}". Change it and try again.`
      : "Nothing was saved. Another record already uses the same value. Change it and try again.";
  }
  if (message.includes("row-level security") || message.startsWith("permission denied")) {
    return NO_PERMISSION;
  }
  // .single() on a write that matched nothing.
  if (code === "PGRST116") return NO_PERMISSION;
  if (message.includes("violates foreign key constraint")) {
    return "Nothing was saved. This record is linked to another record that is missing or still needs it. Reload the page and try again.";
  }
  const nullColumn = NULL_COLUMN_REGEX.exec(message)?.[1];
  if (nullColumn) return `Nothing was saved. Fill in the ${words(nullColumn)} and try again.`;
  const rule = CHECK_NAME_REGEX.exec(message)?.[1];
  if (rule) {
    if (RULE_MESSAGES[rule]) return `Nothing was saved. ${RULE_MESSAGES[rule]}`;
    return message.includes("scope")
      ? "Nothing was saved. Choose the college or department that matches the scope type."
      : "Nothing was saved. One of the fields has a value that is not allowed here. Check the form and try again.";
  }
  if (message.startsWith("invalid input syntax") || message.startsWith("invalid input value")) {
    return "Nothing was saved. One of the fields has a value in the wrong format. Check numbers and dates, then try again.";
  }
  if (message === "Failed to fetch" || message === "TypeError: Failed to fetch") {
    return "The server could not be reached. Check your internet connection and try again.";
  }
  return null;
}

/**
 * The message of a caught value. Supabase errors are plain objects with a
 * `message`, not always `Error` instances, so both are read the same way.
 * Common database errors are put into plain words.
 */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err && typeof err === "object" && "message" in err) {
    const { message, code, details } = err as ErrorFields;
    if (typeof message === "string" && message) {
      const readable = databaseMessage(message, code, details);
      if (readable) {
        console.error("Database error:", message, details ?? "");
        return readable;
      }
      return message;
    }
  }
  return typeof err === "string" && err ? err : fallback;
}

export { NO_PERMISSION as NOTHING_SAVED_MESSAGE };
