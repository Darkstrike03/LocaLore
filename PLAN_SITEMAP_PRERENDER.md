# Sitemap + Prerender Plan (temporary context doc)

## Problem

The deployed sitemap at `https://localore.vercel.app/sitemap.xml` had **139 `<loc>` entries**
(10 static, 128 creatures, 1 profile), while the database contains **1,749 creatures** and
**7 public profiles**.

Three compounding causes:

1. **Stale artifact** — `public/sitemap.xml` is committed and `npm run build` never regenerates it.
   There is no `prebuild`, GitHub Action, or Vercel `buildCommand` that runs `generate-sitemap`.
2. **1,000-row cap** — `scripts/generate-sitemap.mjs` requested `&limit=1000`. Supabase/PostgREST
   caps responses at 1,000 rows, so even a manual run would miss ~749 creatures.
3. **Client-rendered SPA** — every `/creatures/<slug>` URL returns the same empty `<div id="app">`
   shell. Googlebot may execute JS, but AI crawlers (GPTBot, PerplexityBot, ClaudeBot,
   OAI-SearchBot, etc.) generally do not, so they see no creature content.

Additional bug found: if the generator is wired into Vercel as-is, it prefers `VERCEL_URL`,
which on Vercel is the deployment host (`localore-xxxx.vercel.app`), not the canonical domain.

## Decisions

- Scope: **Phase 1 + Phase 2**.
- Build failure policy: **fail the deploy** on sitemap/prerender errors.
- Canonical base: **hardcode `https://localore.vercel.app`** (allow `PUBLIC_URL` override).
- Prerender depth: **full entry** (description, origin, abilities, survival tips, etc.).

## Phase 1 — Sitemap

- Rewrite `scripts/generate-sitemap.mjs`:
  - paginated fetch (`limit=1000&offset=n`, ordered) until exhausted;
  - creatures select `slug,updated_at`; users select `username`;
  - canonical base `https://localore.vercel.app`;
  - add `/map` and `/calendar` to static routes;
  - per-creature `lastmod` from `updated_at`, XML-escaped;
  - write `public/sitemap.xml`, exit non-zero on failure.
- `package.json`: add `"prebuild": "node scripts/generate-sitemap.mjs"` so it runs before
  `vite build` copies `public/` into `dist/`.
- Regenerate and commit `public/sitemap.xml` (~1,766 URLs).

## Phase 2 — Prerender creature pages

- New `scripts/prerender-creatures.mjs`, run after `vite build`:
  - paginate all creatures from Supabase;
  - clone `dist/index.html`;
  - write `dist/creatures/<slug>/index.html` with per-page title, meta description,
    canonical, OG/Twitter tags, `Article` + `BreadcrumbList` JSON-LD, and full static
    content inside `<div id="app">` (inline styles; Tailwind classes only used in the
    script would be purged from the compiled CSS);
  - keep the app's script/link tags so `createRoot` takes over for human visitors;
  - HTML-escape dynamic text, sanitize slugs, exit non-zero on failure.
- `package.json`: `"build": "tsc && vite build && node scripts/prerender-creatures.mjs"`.
- `vercel.json`: explicit rewrite `/creatures/:slug -> /creatures/:slug/index.html` before
  the SPA catch-all.

## Verification

- `npm run build` → `dist/sitemap.xml` ~1,766 `<loc>`, `dist/creatures/` 1,749 folders.
- Inspect a prerendered file for real content + meta without JS.
- After deploy: `curl https://localore.vercel.app/creatures/kelpie` contains creature text;
  resubmit sitemap in Google Search Console and Bing Webmaster Tools.

## Notes / follow-ups

- `/`, `/library`, `/about` remain SPA shells to non-JS crawlers; prerendering those is a
  small later add-on.
- Client queries (`HomePage`, `LibraryPage`) also hit the 1,000-row cap; paginating them so the
  UI shows all 1,749 is a separate follow-up (not in this change).
- This doc is temporary context for the PR and can be deleted before merge.
