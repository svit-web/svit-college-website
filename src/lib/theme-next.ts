// Next.js-safe admin write for hero appearance settings. Runs in the
// browser with the admin's session so RLS decides who may write
// (global admins and the Home Page section) — matches the rest of the admin panel's write pattern.
import { createClient } from "@/app/lib/supabase/client";
import { DEFAULT_HERO_APPEARANCE, type HeroAppearance } from "@/lib/theme";
import { toJson } from "@/lib/json";
import { mustChange } from "@/lib/admin-write";

const HERO_APPEARANCE_KEY = "hero_appearance";
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export async function setHeroAppearance(appearance: HeroAppearance): Promise<HeroAppearance> {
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

  // An update, not an upsert: an upsert is also checked as a new row, and only a global
  // admin may create settings. The row exists and belongs to the Home Page section.
  await mustChange(
    supabase
      .from("app_settings")
      .update({ value: toJson(payload), updated_at: new Date().toISOString() })
      .eq("key", HERO_APPEARANCE_KEY)
      .select("key"),
  );

  return payload;
}
