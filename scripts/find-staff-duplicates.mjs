/**
 * Read-only duplicate finder for public.staff_profiles.
 *
 * Detects:
 *   1. Exact normalized matches (first_name + last_name)
 *   2. Swapped first_name / last_name matches
 *   3. Near / fuzzy matches (typos, initials, middle-name bleed, Levenshtein similarity)
 *
 * Strictly read-only — performs SELECT queries only, never modifies records.
 *
 * Usage:
 *   node scripts/find-staff-duplicates.mjs
 *   node scripts/find-staff-duplicates.mjs --threshold=0.8
 *   node scripts/find-staff-duplicates.mjs --include-deleted
 *   node scripts/find-staff-duplicates.mjs --json
 */
import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env");
} catch {
  // .env may not exist if env vars are already populated in the shell
}

const args = new Set(process.argv.slice(2));
const jsonOutput = args.has("--json");
const includeDeleted = args.has("--include-deleted");
const thresholdArg = process.argv.slice(2).find((a) => a.startsWith("--threshold="));
const SIMILARITY_THRESHOLD = thresholdArg ? Number(thresholdArg.split("=")[1]) : 0.8;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const key =
  serviceKey ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or Supabase key (SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).",
  );
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const HONORIFIC_REGEX =
  /^(?:(?:dr|prof|mr|mrs|ms|miss|er|shri|smt)\.\s*|(?:dr|prof|mr|mrs|ms|miss|er|shri|smt)\s+)/i;
const PUNCT_REGEX = /[.,'’"`\-_/()]+/g;
const SPACE_REGEX = /\s+/g;

function normalizePart(value) {
  let s = String(value ?? "")
    .trim()
    .toLowerCase();
  while (HONORIFIC_REGEX.test(s)) {
    s = s.replace(HONORIFIC_REGEX, "");
  }
  return s.replace(PUNCT_REGEX, " ").replace(SPACE_REGEX, " ").trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

function similarity(a, b) {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

function classifyPair(a, b) {
  if (!a.full && !b.full) return null;

  // 1. Exact first + last match
  if (a.first === b.first && a.last === b.last && a.full) {
    return { kind: "exact", score: 1, reason: "exact first_name + last_name" };
  }

  // 2. Swapped first / last name
  if (a.first && a.last && a.first === b.last && a.last === b.first) {
    return { kind: "swapped", score: 1, reason: "first_name and last_name swapped" };
  }

  // 3. Same token set regardless of order/middle name (e.g. "patel rajesh" vs "rajesh kumar patel")
  if (a.fullNoSpaces && a.fullNoSpaces === b.fullNoSpaces) {
    return { kind: "exact", score: 1, reason: "same name ignoring spaces" };
  }

  // 4. Same last_name + first initial or prefix (e.g. "r shah" vs "rajesh shah")
  if (a.last && a.last === b.last && a.first && b.first) {
    const [shorter, longer] =
      a.first.length <= b.first.length ? [a.first, b.first] : [b.first, a.first];
    if (
      (shorter.length === 1 && longer.startsWith(shorter)) ||
      (shorter.length >= 3 && longer.startsWith(shorter))
    ) {
      return {
        kind: "near",
        score: Number(similarity(a.full, b.full).toFixed(3)),
        reason: `same last_name, first_name initial/prefix ("${shorter}" vs "${longer}")`,
      };
    }
    const firstSim = similarity(a.first, b.first);
    if (firstSim >= 0.72) {
      return {
        kind: "near",
        score: Number(similarity(a.full, b.full).toFixed(3)),
        reason: `same last_name, similar first_name (${Math.round(firstSim * 100)}%)`,
      };
    }
  }

  // 5. Same first_name + very similar last_name (e.g. "Patel" vs "Patil")
  if (a.first && a.first === b.first && a.last && b.last) {
    const lastSim = similarity(a.last, b.last);
    if (lastSim >= 0.75) {
      return {
        kind: "near",
        score: Number(similarity(a.full, b.full).toFixed(3)),
        reason: `same first_name, similar last_name (${Math.round(lastSim * 100)}%)`,
      };
    }
  }

  // 6. Overall full-name fuzzy match (handles typos across both names or missing spaces)
  const fullSim = similarity(a.full, b.full);
  const fullNoSpaceSim = similarity(a.fullNoSpaces, b.fullNoSpaces);
  const bestSim = Math.max(fullSim, fullNoSpaceSim);
  if (bestSim >= SIMILARITY_THRESHOLD) {
    return {
      kind: "near",
      score: Number(bestSim.toFixed(3)),
      reason: `fuzzy full-name match (${Math.round(bestSim * 100)}%)`,
    };
  }

  // 7. Swapped fuzzy match (e.g. minor typo + swapped first/last)
  const swappedSim = similarity(a.full, `${b.last} ${b.first}`.trim());
  if (swappedSim >= Math.max(SIMILARITY_THRESHOLD, 0.84)) {
    return {
      kind: "near",
      score: Number(swappedSim.toFixed(3)),
      reason: `fuzzy swapped-name match (${Math.round(swappedSim * 100)}%)`,
    };
  }

  return null;
}

async function fetchAllStaff() {
  const PAGE = 1000;
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = supabase
      .from("staff_profiles")
      .select(
        "id, title, first_name, middle_name, last_name, email, employee_code, muster_number, status, deleted_at, staff_department_assignments(departments(code, name))",
      )
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);

    if (!includeDeleted) {
      query = query.is("deleted_at", null);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

function summarize(row) {
  const depts = (row.staff_department_assignments ?? [])
    .map((a) => a?.departments?.code || a?.departments?.name)
    .filter(Boolean);

  return {
    id: row.id,
    name: [row.title, row.first_name, row.middle_name, row.last_name]
      .filter(Boolean)
      .join(" ")
      .replace(SPACE_REGEX, " ")
      .trim(),
    first_name: row.first_name,
    middle_name: row.middle_name,
    last_name: row.last_name,
    email: row.email,
    employee_code: row.employee_code,
    muster_number: row.muster_number,
    status: row.status,
    deleted_at: row.deleted_at,
    departments: [...new Set(depts)],
  };
}

function formatLine(r) {
  const meta = [
    `id=${r.id}`,
    `status=${r.status}`,
    r.deleted_at ? "DELETED" : null,
    r.departments.length ? `dept=${r.departments.join(",")}` : null,
    r.email ? `email=${r.email}` : null,
    r.employee_code ? `code=${r.employee_code}` : null,
    r.muster_number != null ? `muster=${r.muster_number}` : null,
  ]
    .filter(Boolean)
    .join(" | ");
  return `  - "${r.name}" (first="${r.first_name ?? ""}", last="${r.last_name ?? ""}")\n    ${meta}`;
}

async function main() {
  const rows = await fetchAllStaff();
  const normalized = rows.map((row) => {
    const first = normalizePart(row.first_name);
    const last = normalizePart(row.last_name);
    const full = `${first} ${last}`.trim();
    return {
      raw: row,
      summary: summarize(row),
      first,
      last,
      full,
      fullNoSpaces: full.replace(SPACE_REGEX, ""),
    };
  });

  const exact = [];
  const swapped = [];
  const near = [];

  for (let i = 0; i < normalized.length; i++) {
    for (let j = i + 1; j < normalized.length; j++) {
      const match = classifyPair(normalized[i], normalized[j]);
      if (!match) continue;
      const entry = {
        kind: match.kind,
        score: match.score,
        reason: match.reason,
        a: normalized[i].summary,
        b: normalized[j].summary,
      };
      if (match.kind === "exact") exact.push(entry);
      else if (match.kind === "swapped") swapped.push(entry);
      else near.push(entry);
    }
  }

  near.sort((x, y) => y.score - x.score);

  if (jsonOutput) {
    console.log(
      JSON.stringify(
        {
          totalScanned: rows.length,
          usingServiceRole: Boolean(serviceKey),
          includeDeleted,
          threshold: SIMILARITY_THRESHOLD,
          counts: { exact: exact.length, swapped: swapped.length, near: near.length },
          exact,
          swapped,
          near,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(`Scanned ${rows.length} staff_profiles records (read-only).`);
  if (!serviceKey) {
    console.log(
      "Note: Using publishable/anon key — RLS may hide draft, archived, or soft-deleted records. Set SUPABASE_SERVICE_ROLE_KEY to scan all rows.",
    );
  }
  console.log(`Threshold for fuzzy matches: ${SIMILARITY_THRESHOLD}`);
  console.log(
    `Found: ${exact.length} exact | ${swapped.length} swapped | ${near.length} near-match pair(s).\n`,
  );

  const printSection = (title, list) => {
    if (list.length === 0) return;
    console.log(`=== ${title} (${list.length}) ===`);
    for (const pair of list) {
      console.log(`\n[${pair.reason} | score=${pair.score}]`);
      console.log(formatLine(pair.a));
      console.log(formatLine(pair.b));
    }
    console.log("");
  };

  printSection("EXACT DUPLICATES", exact);
  printSection("SWAPPED FIRST/LAST NAME", swapped);
  printSection("NEAR / SIMILAR MATCHES", near);
}

main().catch((err) => {
  console.error("Failed to scan staff_profiles:", err.message);
  process.exit(1);
});
