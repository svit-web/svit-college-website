import type { Json } from "@/integrations/supabase/types";

/**
 * Hand-written settings/metadata interfaces are plain JSON but lack Json's
 * index signature, so TypeScript won't accept them as a jsonb value directly.
 * Use this at the write boundary instead of `as any`.
 */
export function toJson<T>(value: T): Json {
  return value as unknown as Json;
}
