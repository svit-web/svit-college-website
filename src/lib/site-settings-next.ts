// Next.js-safe admin writes for site settings (app_settings table). Runs in
// the browser with the admin's session so RLS enforces global-admin-only
// write access — matches the rest of the admin panel's write pattern.
import { createClient } from "@/app/lib/supabase/client";
import {
  MISC_KEYS,
  parseContactInfo,
  type ContactInfoSettings,
  type MiscSettings,
} from "@/lib/site-settings-types";
import { saveSetting } from "@/lib/save-record";

/** `loaded` is what the form was opened with. A field someone else changed since then is refused. */
export async function saveContactInfo(
  data: ContactInfoSettings,
  loaded: ContactInfoSettings,
): Promise<ContactInfoSettings> {
  await saveSetting(createClient(), {
    key: "contact_info",
    loaded,
    edited: data,
    parse: parseContactInfo,
  });
  return data;
}

/** Each setting is its own row, so only the ones changed here are written. */
export async function saveMiscSettings(
  data: MiscSettings,
  loaded: MiscSettings,
): Promise<MiscSettings> {
  const supabase = createClient();
  for (const key of MISC_KEYS) {
    if (data[key] !== loaded[key]) {
      await saveSetting(supabase, { key, loaded: loaded[key], edited: data[key] });
    }
  }
  return data;
}

// Single site-wide label for the enquiry CTA button (homepage banner, college
// hero, course sidebar). Saved on its own so the Settings "Call to action"
// card doesn't also commit unsaved General Settings edits.
export async function saveCtaButtonLabel(label: string, loaded: string): Promise<string> {
  const value = label.trim();
  if (!value) throw new Error("Button text is required.");
  await saveSetting(createClient(), { key: "cta_button_label", loaded, edited: value });
  return value;
}
