// Admin write for the homepage popup banner. Runs in the browser with the
// admin's session; app_settings' RLS only lets global admins write a row with
// no admin_section_id, which is what this one is.
import { createClient } from "@/app/lib/supabase/client";
import {
  HOME_POPUP_KEY,
  homePopupProblems,
  parseHomePopup,
  type HomePopup,
} from "@/lib/home-popup";
import { saveSetting } from "@/lib/save-record";
import { DEFAULT_MISC } from "@/lib/site-settings-types";

export async function saveHomePopup(
  popup: HomePopup,
  /** What the form was opened with. */
  loaded: HomePopup,
  userId: string,
): Promise<HomePopup> {
  const trim = (s: string) => s.trim();
  const payload: HomePopup = {
    ...popup,
    eyebrow: trim(popup.eyebrow),
    title: trim(popup.title),
    title_accent: trim(popup.title_accent),
    body: trim(popup.body),
    primary: { label: trim(popup.primary.label), href: trim(popup.primary.href) },
    secondary: { label: trim(popup.secondary.label), href: trim(popup.secondary.href) },
    image_alt: trim(popup.image_alt),
    poster_href: trim(popup.poster_href),
    minimized_label: trim(popup.minimized_label),
  };

  if (payload.enabled) {
    const problems = homePopupProblems(payload);
    if (problems.length) throw new Error(problems.join(" "));
  }

  await saveSetting(createClient(), {
    key: HOME_POPUP_KEY,
    loaded,
    edited: payload,
    parse: (value) => parseHomePopup(value, DEFAULT_MISC.admission_year),
    userId,
  });
  return payload;
}
