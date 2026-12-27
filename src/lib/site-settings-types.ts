// Types + defaults, shared by both halves of the site-settings seam: the
// public reads in site-settings.functions.ts and the RLS-gated admin writes
// in site-settings-next.ts.
export interface MiscSettings {
  admission_year: string;
  year_established: number;
  antiragging_email: string;
  it_support_email: string;
  ugc_helpline: string;
  og_description: string;
  og_image_url: string | null;
  placement_percentage: number;
  /** When true, public pages show the latest year's % from the Placement trend instead of placement_percentage. */
  placement_use_actual: boolean;
  recruiter_count: number;
  campus_size_acres: number;
  meta_description: string;
  colleges_label: string;
  cta_button_label: string;
}

export interface ContactInfoSettings {
  phone: string;
  email: string;
  address: string;
  full_name: string;
  institute_name: string;
  website_url: string;
  map_iframe_url: string | null;
  office_hours: { weekdays?: string; saturday?: string; sunday?: string };
  social_links: Record<string, string>;
}

export const MISC_KEYS: (keyof MiscSettings)[] = [
  "admission_year",
  "year_established",
  "antiragging_email",
  "it_support_email",
  "ugc_helpline",
  "og_description",
  "og_image_url",
  "placement_percentage",
  "placement_use_actual",
  "recruiter_count",
  "campus_size_acres",
  "meta_description",
  "colleges_label",
  "cta_button_label",
];

export const DEFAULT_MISC: MiscSettings = {
  admission_year: "2026-27",
  year_established: 1997,
  antiragging_email: "antiragging@svitvasad.ac.in",
  it_support_email: "itsupport@svitvasad.ac.in",
  ugc_helpline: "1800-111-656",
  og_description: "Empowering minds, inspiring innovation. Admissions open for 2026-27.",
  og_image_url: null,
  placement_percentage: 95,
  placement_use_actual: false,
  recruiter_count: 200,
  campus_size_acres: 15,
  meta_description:
    "AICTE-approved engineering, management and applied sciences programmes on a 15-acre campus in Vasad, Gujarat. 95% placements, modern labs, vibrant campus life.",
  colleges_label: "Colleges",
  cta_button_label: "Enquire Now",
};

export const DEFAULT_CONTACT: ContactInfoSettings = {
  phone: "+91 2692 274766",
  email: "info@svitvasad.ac.in",
  address: "Beside GIDC Vasad, Vasad – 388306, Anand, Gujarat, India",
  full_name: "Sardar Vallabhbhai Institute of Technology",
  institute_name: "SVIT",
  website_url: "https://svitvasad.ac.in",
  map_iframe_url: null,
  office_hours: { weekdays: "9:00 – 17:00", saturday: "9:00 – 13:00", sunday: "Closed" },
  social_links: {},
};

/** The saved contact details as the admin form shows them, with defaults for missing fields. */
export function parseContactInfo(value: unknown): ContactInfoSettings {
  const contact = (value ?? {}) as Partial<ContactInfoSettings>;
  return {
    phone: contact.phone ?? DEFAULT_CONTACT.phone,
    email: contact.email ?? DEFAULT_CONTACT.email,
    address: contact.address ?? DEFAULT_CONTACT.address,
    full_name: contact.full_name || DEFAULT_CONTACT.full_name,
    institute_name: contact.institute_name || DEFAULT_CONTACT.institute_name,
    website_url: contact.website_url ?? DEFAULT_CONTACT.website_url,
    map_iframe_url: contact.map_iframe_url ?? null,
    office_hours: contact.office_hours ?? {},
    social_links: contact.social_links ?? {},
  };
}
