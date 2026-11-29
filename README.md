# LocaLore

**A living, crowdsourced atlas of folklore creatures, spirits, and local legends.**

LocaLore maps mythical beings from oral tradition, witness accounts, and regional
lore onto an interactive world map. Explore by region, browse the bestiary, and
contribute entries from your own corner of the world.

[![Live site](https://img.shields.io/badge/Live-localore.vercel.app-C8A84B)](https://localore.vercel.app)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-React%2019-3178C6)](https://www.typescriptlang.org/)

## Highlights

- **Interactive world map** — dark, satellite, and vector map modes with pinned entries.
- **Searchable bestiary** — filter creatures by region, type, and verification status.
- **Rich creature profiles** — descriptions, origin stories, abilities, survival tips, artwork, and map coordinates.
- **Community contributions** — submit sightings, verify entries, and build a public profile.
- **Collections and trading** — collect cards, trade with other archivists, and browse the market.
- **Encounters and rituals** — story-driven encounters and ritual mini-games.
- **Discoverable by design** — generated sitemap and static prerendering for search engines and AI crawlers.

## Screenshots

<p align="center">
  <a href="https://localore.vercel.app">
    <img src="docs/screenshots/landing.png" alt="LocaLore landing page" width="100%" />
  </a>
</p>

<p align="center">
  <img src="docs/screenshots/map.png" alt="Interactive folklore creature map" width="49%" />
  <img src="docs/screenshots/library.png" alt="Searchable creature library" width="49%" />
</p>

<p align="center">
  <img src="docs/screenshots/creature.png" alt="Baba Yaga creature profile" width="72%" />
  <img src="docs/screenshots/mobile-map.png" alt="LocaLore map on mobile" width="24%" />
</p>

<details>
<summary>More mobile screenshots</summary>

<p align="center">
  <img src="docs/screenshots/mobile-library.png" alt="LocaLore bestiary on mobile" width="280" />
</p>

</details>

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript |
| Build | Vite 7 |
| Styling | Tailwind CSS |
| Maps | Leaflet / React Leaflet, MapLibre GL |
| Routing | React Router 7 |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions) |
| Hosting | Vercel |
| Screenshots | Playwright |

## Project structure

```text
src/
  components/      shared UI, map, card, and game components
  hooks/           data-fetching and SEO hooks
  lib/             Supabase client, helpers, map configuration
  pages/           route-level pages
  types/           shared TypeScript types
scripts/           sitemap generation and creature prerendering
supabase/          SQL migrations and Edge Functions
public/            static assets, sitemap, robots.txt, llms.txt
docs/screenshots/  screenshots used in this README
```

## Getting started

### Prerequisites

- Node.js 20.19+ (or 22.12+)
- npm
- A Supabase project (free tier works)

### Setup

```bash
git clone https://github.com/Darkstrike03/LocaLore.git
cd LocaLore
npm install
cp .env.example .env
```

Fill in `.env`:

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anonymous/public key |
| `VITE_IMGBB_API_KEY` | No | ImgBB key used for image uploads |

Start the dev server:

```bash
npm run dev
```

> `.env` is gitignored. Never commit keys or secrets.

## Available scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Generate the sitemap, typecheck, build, and prerender creature pages |
| `npm run preview` | Preview the production build locally |
| `npm run generate-sitemap` | Regenerate `public/sitemap.xml` from Supabase |
| `npm run prerender` | Prerender `dist/creatures/<slug>/index.html` (run after a build) |

The production build also emits static creature pages so crawlers that do not run
JavaScript can read the full entries. `vercel.json` routes `/creatures/:slug` to
those prerendered files before the SPA fallback.

## Contributing

> **Workflow rule:** never commit directly to `main`. Always create a branch from
> the latest `main`, do the work there, and merge only after the change is verified.

1. Update `main` and branch from it:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/short-description
   ```
2. Make the change. Keep the branch and commits focused.
3. Run the build and check the affected pages:
   ```bash
   npm run build
   ```
4. Open a pull request against `main`.
5. Merge only after the build and review pass.

### Guidelines

- Match the existing code style and keep components typed.
- Do not commit `.env`, secrets, `node_modules/`, or `dist/`.
- When adding a route, update both `src/App.tsx` and `scripts/generate-sitemap.mjs`.
- When changing creature fields, update `src/types/creature.ts` and
  `scripts/prerender-creatures.mjs`.
- Keep screenshots in `docs/screenshots/` and regenerate them with Playwright when
  the UI changes.

## License

Released under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for
attribution information.
