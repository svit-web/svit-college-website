# 28 - Public UI polish: logo loader, /colleges Bento, Enquire removal, header sizing & Campus Life images

Code-only UI changes pushed to `main` (includes local checkpoint commit `e04aef8`).
No database schema migrations required. *(Optional manual DB data update noted below for Diploma & MBA logos.)*

## Full-Screen Blurred Logo Loader
- Added `src/components/site-next/SiteLogoContext.tsx` to share the dynamic `logoUrl` fetched in `src/app/(site)/layout.tsx` without extra queries.
- Added `src/components/site-next/LogoLoader.tsx` and `@keyframes logo-breathe` / `@keyframes loader-bar` in `src/app/globals.css`:
  - Full-screen `backdrop-blur-md` overlay (`fixed inset-0 z-[90]`) with a large transparent college logo (`128px` / `160px`).
  - Dual rotating navy/crimson rings, ambient glow, calm `2.6s` blur-in/out blink cycle (`opacity: 0.35`, `blur(4px)` → `opacity: 1`, `blur(0px)`), sliding progress bar, and rotating motivational quotes (SSR-safe initial line).
- Replaced `<PageSkeleton />` with `<LogoLoader />` in `src/components/site-next/PageTransition.tsx` (`60ms` delay + `650ms` minimum visible duration so desktop navigations show the loader cleanly without sub-100ms flicker) and all public `loading.tsx` files (`(site)`, `about`, `campus-life`, `courses`, `colleges/[college]`, `departments/[dept]`, `gallery`). `/admin`'s `NavigationSpinner` stays unchanged.

## `/colleges` Bento Cards & Transparent Logos
- Updated `src/app/(site)/colleges/page.tsx` to reuse `<InstitutesBentoGrid />` for consistent two-tone zero-radius Bento cards with watermark logos.
- Updated `src/components/site-next/InstitutesBentoGrid.tsx`: removed the white box wrapper around `<CollegeLogo />`, bumped logo size from `48px` to `64px`, removed the `z-10` stacking context blocking `mix-blend-multiply`, and added subtle `brightness-[1.03] contrast-[1.06]` so white JPEG/PNG backgrounds blend into the tinted cards.
- *(Optional one-off SQL provided to reuse `.../logos/svit.png` for `diploma` and `svit-mba` in `public.colleges`.)*

## Campus Life Images: Transparent Background & Tight Image Borders
- Updated `src/components/site-next/PhotoSlider.tsx`, `src/components/site-next/DetailPageLayout.tsx`, and `src/components/site-next/CenterPageSections.tsx`:
  - Changed image container backgrounds to `bg-transparent`.
  - Removed outer container box borders and applied `border-2 border-line-strong` directly onto the image element (centered naturally for `object-contain` images so the border hugs the actual photo tightly).

## Homepage, College Heroes, Header & Tabs (includes `e04aef8`)
- **Removed `Enquire Now` CTA** from homepage hero (`src/components/site-next/HeroNew.tsx`) and college landing heroes (`src/components/site-next/CollegeLandingPage.tsx`), promoting **Explore Courses** / **Explore Programmes** to `pillPrimary`.
- **Header sizing & top clearance** (`Logo.tsx`, `Header.tsx`, `PageHero.tsx`, `NotFoundPanel.tsx`, detail pages, `CollegeLandingPage.tsx`): `72px` desktop logo, `lg:text-lg xl:text-xl` title, `h-[96px]` navbar row, and `lg:pt-[156px]` / `lg:pt-[clamp(156px,18vh,188px)]` clearance.
- **Zero border radius (`rounded-none`)** across all homepage Bento cards (`InstitutesBentoGrid`, `TrustBand`, `Carousel`, `StatsBentoGrid`, `CampusLifeGrid`, `WhyChooseGrid`, `NewsEventsSection`, `RecruitersMarquee`).
- **Homepage & Footer alternating palette** (`src/app/(site)/page.tsx`, `src/components/site-next/Footer.tsx`): white (`#ffffff`) and light ivory (`#fffdf4`) alternating sections with `#e2e8f0` dividers.
- **Campus Life tabs (`CampusLifeNav`, `CampusMegaPanel`, `campus-life/page.tsx`, `student-groups/page.tsx`, `build-search-index.ts`)**: renamed `Clubs` to **`Student's Clubs`**.

## Verify
1. `cmd /c "npx tsc --noEmit"` and ESLint passed with `0` errors across all edited files.
2. Check navigation loader on both desktop and mobile, `/colleges` logo blending, `/campus-life/*` image frames, homepage `rounded-none` Bento layout, and hero buttons on `/` and `/colleges/[college]`.
