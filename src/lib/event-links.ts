// Event URLs follow the DB's slug uniqueness rules (unique_event_slug_dept /
// unique_event_slug_global): a department event's slug is only unique within
// its department, so it lives under that department. Global, college and club
// events (department_id IS NULL) have globally unique slugs and stay under
// /campus-life/events.

export function eventHref(slug: string, departmentCode?: string | null): string {
  return departmentCode
    ? `/departments/${departmentCode}/events/${slug}`
    : `/campus-life/events/${slug}`;
}
