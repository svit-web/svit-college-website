# 20 - Build reliability and faster CI

No migration. On `main` (commits `a569f00`, `cf12fbb`) except the retry tweak in `24487da`.

## CI
- `docker-build.yml`: removed `cache-from`/`cache-to: type=gha,mode=max`. Exporting the cache took
  1.5-2 min per run but could only skip `bun install` (8 s), because `COPY . .` invalidates the build
  stage on every commit.
- `Dockerfile`: removed the second search-index step (`next start` + reindex). `bun run build`
  already writes `public/search-index.json`.
- Result: "Build and push" went from 4 min 16 s to 1 min 59 s.

## Self-hosted Supabase errors during builds
- Builds failed with Cloudflare 502 and openresty 500 responses from `db.svitvasad.ac.in`.
- Cause: caching on the server's openresty proxy. After the owner turned it off (2026-12-17), a full
  build generated 716 pages in 6.6 s with no errors, and a single `.in()` request with 109 ids
  returned 200 (it returned 502 before).
- Code safeguards kept anyway:
  - `src/lib/batch.ts`: long `.in()` id lists are queried in batches of 50 (entry albums, gallery
    covers, department staff experience).
  - `src/lib/supabase-public.ts`: GET/HEAD reads retry up to 3 times (0.5 s, 1.5 s, 3 s, jittered)
    on 500/502/503/504 or a network error. Writes are never retried.

## Verify
1. Push to `main`: the Docker build passes in about 2 minutes.
2. `/campus-life/events` and the gallery load all album covers.
