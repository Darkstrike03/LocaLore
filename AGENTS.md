# Repository workflow

`main` is the protected, production-ready branch. **Never commit directly to `main`.**

For every change or new feature:

1. Update and branch from `main`:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b <type>/<short-description>
   ```
   Use `feat/`, `fix/`, `chore/`, or `docs/` prefixes.
2. Make the change and keep the branch focused.
3. Run `npm run build` and verify the affected pages.
4. Open a pull request against `main`.
5. Merge only after the build and review pass.

Additional rules:

- Do not mix unrelated changes in one branch or pull request.
- Never commit `.env`, secrets, `node_modules/`, or `dist/`.
- When adding a route, update both `src/App.tsx` and `scripts/generate-sitemap.mjs`.
- When changing creature fields, update `src/types/creature.ts` and
  `scripts/prerender-creatures.mjs`.
