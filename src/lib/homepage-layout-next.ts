// Admin write for the homepage section order. Runs in the browser with the
// admin's session; app_settings' RLS only lets global admins write a row with
// no admin_section_id, which is what this one is. The browser client
// revalidates the public site after writes.
import { createClient } from "@/app/lib/supabase/client";
import { saveSetting } from "@/lib/save-record";
import {
  HOMEPAGE_LAYOUT_KEY,
  parseHomepageLayout,
  type HomepageLayoutEntry,
} from "@/lib/homepage-layout";

export async function saveHomepageLayout(
  layout: HomepageLayoutEntry[],
  /** What the form was opened with. */
  loaded: HomepageLayoutEntry[],
  userId: string,
): Promise<HomepageLayoutEntry[]> {
  const payload = parseHomepageLayout(layout);
  await saveSetting(createClient(), {
    key: HOMEPAGE_LAYOUT_KEY,
    loaded,
    edited: payload,
    parse: parseHomepageLayout,
    userId,
  });
  return payload;
}
