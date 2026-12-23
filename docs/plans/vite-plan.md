# Build the Site With Vite: Plan

The decision is `docs/decisions/2026-12-11-vite.md`. Every slice is built, and the switch is released (#2755, Dec 16 2026). Slice 6, which removed the old build (#2820, Dec 18 2026), is not released yet: the first release with it stops carrying the old source files, so undoing a release goes back only to another Vite release. What is left is under "Still Open". The full plan and the record of each slice are in git history.

## How the Build Works

- `scripts/build.sh` (which Netlify runs, from `production` only) calls `scripts/build-vite.sh`. Five entries in one multi-page build: `login.html`, `teacher/app.html`, `teacher-mobile/index.html`, `s/index.html`, `health.html`. Each page gets one entry file, shared chunks, one chunk per `import()` and its CSS, all hashed in `dist/bundle/`. Vite writes the `modulepreload` list.
- **Copied as written:** what the app loads by address, not by import: `vendor/`, the curriculum files, `sw.js`, the manifest and icons (kept by name with `vite-ignore`), the workers and what they load, the three scripts before the first paint, `index.html`, `launch.html`, `privacy.html`, `assets/`, and the help site. `tests/vite-build.test.js` fails if the built site lacks an address the app loads by text.
- **Inline scripts** (`window.__ENV` and the worker's registration) come through byte for byte; no plugin adds one. The edge function still fills the Supabase URL and key per request and stamps the nonce; the content policy did not change.
- **The worker's install list** comes from Vite's manifest (`scripts/sw-precache.mjs`); `.map` files are never on it. A tab left open across a release reloads on a failed `import()` through `shared/auto-update.js`'s unsaved-work check (`shared/stale-release.js`).
- **Caching:** `/bundle/*` is cached for a year; pages stay `no-cache`.
- **Sentry:** maps are served beside the files (`skipSourceMaps` on the plugin).
- **Budgets:** one file per page in `tests/bundle-budget/<page>.json`, checked by `scripts/bundle-budget.mjs`; `--update` lowers one, raising is by hand with a reason.
- **Dev:** `npm run dev` and `npm run dev:local` are one Vite dev server (`scripts/dev-local.mjs`). Vitest loads the source and needs no build.

## Still Open

- After a deploy, check with curl what Netlify sends for `/bundle/*`; only a deploy shows it.
- On the build, a failed grade file is asked for again at the same address, which a browser that keeps a failed module load would refuse.
- In WebKit, a worker install that fails part-way and is tried again loses the files it copied from the old cache, so the app cannot start offline until the next release (`e2e/sw-keep-unchanged.spec.js`'s failed-download test; CI runs it in Chromium only).
- If Sentry shows failed imports after a release, keep the previous release's `bundle/` files in each deploy.
- Loading the sample class only in Demo Mode, with `import()`, would shrink every signed-in teacher's first load. A separate change.
- The early list (`teacher/entry-early.js`, `teacher-mobile/entry-early.js` and `startEarly` in `shared/entry-guard.js`) now runs only on the dev server: the build takes it off the pages.
