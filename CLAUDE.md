# CLAUDE.md

SVIT Vasad college website: public marketing site + admin panel. Next.js (App Router, v16, React 19)
+ Supabase (Postgres/Auth/Storage) + Tailwind v4 + Radix/shadcn UI. Migrated from Lovable/Vite/TanStack
Start; the port is functionally complete (branch `nextjs-migration`, main branch `main`).

Read first: `PRODUCT.md` (users, binding constraints), `CONTEXT.md` (domain glossary: Overlay hero vs
Split hero, HeroAppearance, Navbar wordmark, Colleges mega panel…), `docs/README.md` (docs index).

## Rules that bite

- **Next.js here has breaking changes** (see `AGENTS.md`). Check `node_modules/next/dist/docs/` before
  using Next APIs from memory. `middleware.ts` is still in use at the repo root.
- **Lovable sync**: never rewrite pushed history (no force-push / rebase / amend of pushed commits).
- **Branding/facts are binding**: "SVIT Vasad - Sardar Vallabhbhai Institute of Technology", AICTE-approved,
  15-acre Vasad, Gujarat. Don't change without approval.
- **No AI-sounding copy or UI on the public site.** Applies to code, seed data and Supabase content you write.
  - No em dashes in text. Use a full stop, comma, colon or brackets; a hyphen in page titles
    (`Admissions - SVIT Vasad`); an en dash only in ranges. "—" is allowed only as the empty-cell mark in tables.
  - Plain, specific wording. No filler like premier, world-class, vibrant, holistic, state-of-the-art,
    empowering, journey, "what sets us apart", "from X to Y" lists, or "check back soon".
  - No exclamation marks, emoji, greeting headlines or invented claims and numbers. Figures come from Supabase.
  - Visual rules (kickers, weights, radii, motion, fonts) are in the amendments block at the top of
    `docs/design/BEIGE_DESIGN_SYSTEM.md`. Follow them instead of adding gradients, glows, pills or uppercase labels.
- **Content lives in Supabase, not code.** Don't hardcode content that the admin panel edits. Avoid
  caching that produces stale colleges/staff/events/placements/inquiries.
- **Admin must not regress** (CSV imports, staff wizards, media/appearance, menus, CRUD, trash, audit log).
- **Multi-college is core**: assume more than one college/institute in routes, models, and features.
- Prettier: 100 cols, double quotes, semicolons, trailing commas, everywhere. Enforced by ESLint
  (`prettier/prettier`); run `npx eslint . --fix` on code, not `prettier --write .` (it mangles docs).

## Commands

`npm run dev` (`next dev --webpack`) · `npm run build` (`next build` then `tsx scripts/build-search-index.ts`,
which builds the index directly from Supabase content (not a live-server crawl) into
`public/search-index.json`) · `npm run lint` · `npm run format`.
`npm test` runs the tests in `tests/` (shared helpers only, no database). Node 24 (`.nvmrc`). Env (no `.env` committed): `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_PROJECT_ID`, `NEXT_PUBLIC_GA4_ID` (optional),
plus a service-role key read by `src/integrations/supabase/client.server.ts`. Some pages hit Supabase at
build time, so the build needs the public vars.

Lockfiles: `bun.lock` (used by Dockerfile), `package-lock.json`, `pnpm-lock.yaml` all exist. Keep
`bun.lock` consistent with `package.json` if you change deps. `package-lock.json` currently has
uncommitted churn.

Deploy: `Dockerfile` (bun build → node:22-alpine, `output: "standalone"`; standalone skipped when `VERCEL`).
Alpine everywhere so `sharp`'s native binary matches.

## Layout

```
middleware.ts                 Supabase session refresh (getClaims) on all non-asset routes
next.config.ts                standalone output, supabase image patterns, legacy URL redirects
src/app/(site)/               public site (layout fetches nav/menu/settings data for Header/Footer)
src/app/admin/                login, auth/callback, actions.ts (server actions), (dashboard)/* admin pages
src/app/lib/supabase/         client.ts (browser) · server.ts (cookie-aware SSR client, per-request)
src/app/lib/auth/admin.ts     getAdminUser/requireAdmin, role + scope helpers
src/integrations/supabase/    types.ts (generated DB types) · client.server.ts (service-role, server only)
src/lib/*.functions.ts        data-access layer, one per domain (colleges, staff, events, placement…)
src/lib/supabase-public.ts    publicSupabase() cookie-less anon client + unwrap()
src/components/site-next/     public components (+ nav/) · admin-next/ (+ pages/) · ui/ (shadcn)
supabase/migrations/          SQL migrations · supabase/seeds/ seed data
docs/                         migration logs, audits, schema docs, session notes
scripts/                      search index, faculty import/seed generators, baseline capture
```

Route groups: public routes include about, admissions, campus-life (clubs/events/facilities/…),
colleges/[college], courses/[course], departments/[dept], programs/[program], staff/[staff], placement,
gallery/[albumId], news, downloads, grievance, alumni, etc. Dependent pages have their own `not-found.tsx`.

## Patterns

- **Public data**: async Server Components call `src/lib/*.functions.ts` (despite the name, these are
  plain async functions from the TanStack era, not server functions). They use `publicSupabase()` and rely
  on RLS public SELECT policies; filter `status = 'published'` and `deleted_at IS NULL`.
  `layout.tsx` wraps each call in `.catch(() => fallback)` so a failing query degrades instead of 500ing.
- **Admin auth**: `(dashboard)/layout.tsx` calls `getAdminUser()` → redirects to `/admin/login`. Authorized
  role codes: `admin`, `editor`, `department_admin`, `college_admin`, plus the section-scoped
  `sports_secretary` (Sports & Athletics + sports-category achievements only; users whose roles are
  all section-scoped get scope level `"section"` and see only section-granted routes). Roles come
  from `user_roles` (role FK + `scope_type`: global/trust/institute/college/department; the RLS
  helpers gate full-access role codes). User Management has an enable/disable toggle that
  archives/restores all of a user's grants. Server actions must call
  `requireAdmin()` and check the role themselves (see `src/app/admin/actions.ts`); the service-role
  client is imported dynamically and only after that check.
- **Authorization is enforced by RLS** (`is_global_admin()`, `can_write_scoped_record`, scope-aware
  read/write policies). UI scoping (`useUserScope`, `getScopeConstraints`) is convenience only. New
  tables need RLS policies in a migration.
- **Soft deletes + audit logs**: rows carry `status` (draft/published/archived), `deleted_at`, audit cols;
  admin has a Trash page. Use soft delete, not hard delete.
- **Hero system**: `app_settings` key `hero_appearance` → `HeroAppearance`; `HeroPhotoLayer` renders
  photo slideshow (Ken Burns crossfade); `heroOverlayStyles()` for Overlay heroes only.
- **Nav** is Supabase-driven (`menus.functions.ts`) plus featured/ordering flags; Header receives many
  entity lists to build mega panels.
- **Media**: uploads go through client-side compression (`src/lib/image-compression.ts`, `@jsquash/*`);
  the server-side compression mode is non-functional (Cloudflare-era note in `deferred-issues.md`).
- **CSV imports**: `faculty-import.ts`, `achievements-import.ts` (papaparse). scripts/ has Python
  generators for faculty seed SQL.
- Styling: Tailwind v4 tokens in `src/app/globals.css` (`paper/surface/ink/line` palette + shadcn vars);
  fonts Inter + Playfair Display; animation via framer-motion, GSAP, Lenis (smooth scroll toggle).

## Checklist for a new admin feature

- Edit with `saveRecord()`, settings with `saveSetting()`; other updates and deletes with `mustChange()`. Never ignore
  the result of a write (lint: `svit/no-ignored-write`). Show errors with `errorMessage()`.
- Disable Save while saving and while `useUploading()` is true. Put tabs in `TabPanel`.
- New table: RLS policies, anon reads only published and not trashed rows, unique indexes only over live rows, the two
  `a0_` trash triggers, an `updated_at` trigger. Then run `supabase/checks/database-rules.sql`.
- New check constraint: add its sentence to `RULE_MESSAGES` in `src/lib/errors.ts`.
- Compare event and expiry dates with `todayInIndia()`.
- Try it as a limited role too, and with a second person editing the same record.

## Known gaps / cautions

- `docs/audits/deferred-issues.md`: `placement_cells` has no tracked `CREATE TABLE` migration; the
  `20260728120000` migration has inert dead `user_roles` SQL (live shape is the role-FK one).
- Docs are partly stale (`docs/sessions/*`, `docs/database/SUPABASE_SCHEMA.md`, `migration/implemented/status_summary.md`
  still reference TanStack routes/old counts). Treat the code and live DB as truth; `docs/migration/NEXTJS_MIGRATION_PHASE7_8_STATUS.md`
  is the latest migration status.
- Remaining cutover items (Vercel preview parity, production steps) need the owner's access.
- `typedRoutes` is disabled; no `.env.example` exists. No explicit `any` is left (lint enforces it);
  dynamic-table admin code (CRUD manager, Trash) narrows at one commented boundary cast instead.
- Supabase project ref for the MCP server is in `.mcp.json`; migrations are applied to a live DB
  that has drifted from tracked history before. Inspect the live schema before writing migrations.
- **A second, self-hosted Supabase instance** (college server) is **production**: the site runs
  against it. Access it only via the `supabase-selfhosted` MCP server in `.mcp.json` (never SSH).
  Read `docs/infra/SELF_HOSTED_SUPABASE.md` before touching it: migrations, post-resync checks,
  and what counts as an operator task.
