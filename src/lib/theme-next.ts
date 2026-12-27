// Next.js-safe admin write for hero appearance settings. Runs in the
// browser with the admin's session so RLS decides who may write
// (global admins and the Home Page section) — matches the rest of the admin panel's write pattern.
import { createClient } from "@/app/lib/supabase/client";
import { parseHeroAppearance } from "@/lib/theme.functions";
import { DEFAULT_HERO_APPEARANCE, type HeroAppearance } from "@/lib/theme";
import { saveSetting } from "@/lib/save-record";

const HERO_APPEARANCE_KEY = "hero_appearance";
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export async function setHeroAppearance(
  appearance: HeroAppearance,
  /** What the form was opened with. */
  loaded: HeroAppearance,
): Promise<HeroAppearance> {
  const supabase = createClient();
  const clamp = (n: unknown, min: number, max: number, fallback: number) =>
    typeof n === "number" && Number.isFinite(n)
      ? Math.min(max, Math.max(min, Math.round(n)))
      : fallback;

  const isHexColor = (v: unknown): v is string => typeof v === "string" && HEX_COLOR_REGEX.test(v);

  const payload: HeroAppearance = {
    ...appearance,
    heroImageOpacity: clamp(
      appearance.heroImageOpacity,
      0,
      100,
      DEFAULT_HERO_APPEARANCE.heroImageOpacity,
    ),
    heroOverlayOpacity: clamp(
      appearance.heroOverlayOpacity,
      0,
      100,
      DEFAULT_HERO_APPEARANCE.heroOverlayOpacity,
    ),
    heroOverlayColor: isHexColor(appearance.heroOverlayColor) ? appearance.heroOverlayColor : null,
    heroTextColor: isHexColor(appearance.heroTextColor) ? appearance.heroTextColor : null,
    heroBlurPx: clamp(appearance.heroBlurPx, 0, 20, DEFAULT_HERO_APPEARANCE.heroBlurPx),
  };

  await saveSetting(supabase, {
    key: HERO_APPEARANCE_KEY,
    loaded,
    edited: payload,
    parse: parseHeroAppearance,
  });

  return payload;
}
