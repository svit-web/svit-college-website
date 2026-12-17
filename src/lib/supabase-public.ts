// Shared server-side Supabase client for public content reads (no cookies,
// no auth context — the anon/publishable key relies on RLS's public SELECT
// policies). Used by *.functions.ts files for Server Component data fetching.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// The self-hosted Supabase sits behind a proxy that occasionally answers a
// read with 500/502/503/504 under load (seen during builds, which fire
// hundreds of queries at once). Retry idempotent reads a couple of times
// before giving up; writes are never retried.
const RETRY_STATUSES = new Set([500, 502, 503, 504]);
const RETRY_DELAYS_MS = [500, 1500, 3000];

async function fetchWithRetry(input: RequestInfo | URL, init: RequestInit): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const retryable = method === "GET" || method === "HEAD";
  for (let attempt = 0; ; attempt++) {
    const canRetry = retryable && attempt < RETRY_DELAYS_MS.length;
    try {
      const res = await fetch(input, init);
      if (!canRetry || !RETRY_STATUSES.has(res.status)) return res;
    } catch (err) {
      if (!canRetry) throw err;
    }
    // Jitter so parallel build workers don't all retry in the same instant.
    const delay = RETRY_DELAYS_MS[attempt] * (0.75 + Math.random() * 0.5);
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

export function publicSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (
          (key.startsWith("sb_publishable_") || key.startsWith("sb_secret_")) &&
          headers.get("Authorization") === `Bearer ${key}`
        ) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetchWithRetry(input, { ...init, headers });
      },
    },
  });
}

export function unwrap<T>(
  result: { data: T | null; error: { message: string } | null },
  label: string,
): T {
  if (result.error) {
    console.error(`Error fetching ${label}:`, result.error);
    throw result.error;
  }
  return result.data as T;
}

/**
 * Like unwrap(), for queries whose rows are mapped onto a hand-written
 * interface (narrower unions, nested joins) that the generated row type can't
 * be assigned to directly. The cast is deliberate and lives here, once.
 */
export function unwrapAs<T>(
  result: { data: unknown; error: { message: string } | null },
  label: string,
): T {
  return unwrap<T>(result as { data: T | null; error: { message: string } | null }, label);
}
