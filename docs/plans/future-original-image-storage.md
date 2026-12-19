# Future plan: keep original uploaded photos

Status: idea only, not scheduled. Written 2026-12-19. Do not start without the owner's go-ahead.

## Why

Photos reach the site from many faculty computers. There is no central archive, so the site is
often the only shared copy. Today the admin upload keeps only a reduced version
(`src/lib/upload-media-next.ts` → `src/lib/image-compression.ts`):

- The longest side is capped at 2000 px.
- JPEG and WebP become WebP at quality 88. PNG stays PNG.
- The original file is never uploaded. If compression fails, the original goes up unchanged instead.

## Numbers on 2026-12-19 (self-hosted prod)

| Bucket | Files | Total | Average | Largest |
| --- | --- | --- | --- | --- |
| media | 1,264 | 580 MB | 470 kB | 6.1 MB |
| staff-photos | 434 | 67 MB | 158 kB | 6.6 MB |

Phone originals are usually 3–8 MB, so keeping them would grow storage roughly tenfold.

## Proposed shape

- A new **private** bucket (for example `media-originals`), readable by admins only. Phone photos
  carry GPS location and device details in EXIF, so originals must never be public.
- The compressed copy stays exactly as it is now; the public site keeps using it.
- Each media record stores where its original is kept, and the Media library gets a
  "Download original" action.
- Upload the compressed copy first so the admin can save and carry on. The original then uploads
  in the background, which matters on slow campus Wi-Fi.

## Work involved

- Migration: bucket plus storage RLS policies. Apply to self-hosted prod and to the cloud project
  `agezrfclusigfqysbxwb`.
- A column for the original's path on the media table(s). Inspect the live schema first.
- Change `uploadMediaFile`, which every admin image upload uses, and test all callers.
- The download action in the Media library.
- Roughly a day of work plus a click-through of every upload screen.

## Caveats

- Only new uploads benefit. Originals of the existing ~1,700 files were never stored. Ask
  departments to send any originals they still have.
- This is not a backup. Both buckets sit on the same college server. Storage must be included in
  the server backups (an operator task, see `docs/infra/SELF_HOSTED_SUPABASE.md`), and the
  server's free disk space has to be checked.

## Related, smaller fix

Large photo-like PNGs stay PNG after compression. Two Board of Management photos are
1556 × 2000 PNGs of about 5.5 MB each, so the Next.js image optimizer is slow on their first
request. Options: convert big opaque PNGs to WebP on upload (keep PNG for small or transparent
images), or re-upload those two as JPEG.
