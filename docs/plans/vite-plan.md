# Build the Site with Vite: Plan

**Status: slices 0 to 5 built; the switch released Dec 16 2026; slice 6 waits.** Written Dec 10 2026. The decision is `docs/decisions/2026-12-11-vite.md`. Slices 1 to 4 merged Dec 16 (#2736, #2741, #2742, #2740), and slice 5, the switch, merged as #2747 and was released in #2755 the same day: Netlify now builds with Vite. Slice 6, removing the old path, is due a week after that release, about Dec 23 2026. "Where Things Stand" below describes the build before the switch.

**In one line:** Vite reads each page's import graph and writes a few minified files named after their contents into `dist/`, in place of the hundreds of files `scripts/build.sh` copies today. The source, the tests and Demo Mode stay as they are.

## Where Things Stand

- `scripts/build.sh` copies the app into `dist/` as written, then writes four things into the copy: the `modulepreload` list from the import graph (`scripts/modulepreload.mjs`), the worker's install list (`scripts/sw-precache.mjs`), each installed file's fingerprint (`scripts/sw-fingerprints.mjs`) and the release tag on each page (`scripts/sw-release-pages.mjs`).
- Netlify runs `bash scripts/build.sh` and publishes `dist`, from the `production` branch only. Scripts are served `max-age=0, must-revalidate`, because their names never change.
- `netlify/edge-functions/inject-env.js` fills in `__SUPABASE_URL__` and `__SUPABASE_KEY__` in each page and stamps a fresh nonce on every `<script` and `<style` tag. Scripts are allowed from `'self'` and the nonce.
- The browser specs serve `dist/` through that edge function (`scripts/build-e2e.sh`, `scripts/e2e-server.mjs`).
- Vite 8.3.8 is already in `node_modules`: Vitest runs on it. It is not a direct dependency.

## What Vite Builds

**Five entries, one multi-page build:** `login.html`, `teacher/app.html`, `teacher-mobile/index.html`, `s/index.html`, `health.html`. Each built page keeps its path, so the rewrites in `netlify.toml` (`/dashboard` to `teacher/app.html` and the rest) do not change. For each page Vite writes one entry file, shared chunks for the code two pages share, one chunk per `import()` (Reports, the on-demand Assignments files, the `withScripts` features), and the page's CSS, all into `dist/bundle/` with hashed names. (Not `assets/`, Vite's default: the repo already has an `assets/` folder.) Vite writes the page's `<link rel="modulepreload">` list itself, so `scripts/modulepreload.mjs` is not run on this build.

**Copied as they are, by a step after `vite build`:** the files kept classic on purpose and anything the app loads by its address rather than by an import:

- `vendor/` (Supabase, Sentry's SDK, pdf.js, fflate, jsQR, opus, the transcript runtime), `curriculum_data.js`, `curriculum_by_course.json`, `curriculum_crosswalk.json`, `roster-template.csv`.
- `sw.js`, `manifest.json`, the icons, `favicon.svg` and the Home Screen launch images. Vite would otherwise rename the manifest and icons; their tags get Vite's `vite-ignore` attribute so they keep their names.
- The workers and what they load (`shared/audio-squeeze-worker.js` and its six parts, `shared/scan-label-worker.js`, `shared/scan-label-look.js`, `shared/transcribe-worker.js`), and the scripts that run before the first paint (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`).
- `index.html`, `launch.html` and `privacy.html`, which load only files above; `assets/`; the help site (below).

`login.css` is part of the sign-in page's entry. The page's own script is `shared/login-auth.js`, a module like any other app file.

A unit test in slice 1 finds every address the app loads by text (`new Worker('…')`, `importScripts`, the 17 files that add a `<script>` tag, `fetch('/…json')`) and fails if the built site lacks one.

**Inline scripts are left alone.** Vite does not touch an inline classic `<script>`, so the scripts that set `window.__ENV` (with the two placeholders) and register the worker come through byte for byte. A test holds that. No inline script is added: no `@vitejs/plugin-legacy`, which writes some.

**Browsers.** `build.target` is set to the newest syntax the source already uses (slice 1 measures it), so the minifier never writes syntax newer than the source and no phone that works today stops working. Module tags and `import()` already need iOS 11.3 or Chrome 63.

**`npm run dev` serves the source through Vite's dev server** (changed Dec 16 2026 for `docs/plans/ts-rename-plan.md`: a browser cannot run a `.ts` file itself). `npm run dev` and `npm run dev:local` are one server, `scripts/dev-local.mjs` (`--demo` for the first: no keys). Classic scripts, workers and the service worker go out as the file on disk, as the build copies them. Until December 16 `npm run dev` was `serve` on the source. `vite.config.js` is only for the build; `vitest.config.js` takes priority for the tests, so the tests do not read it.

## Netlify and the Content Policy

- **Build command** stays `bash scripts/build.sh`. After the switch it runs `npx vite build`, the copy step, then the worker and release-tag steps it runs today. **Publish dir** stays `dist`. Until the switch, the Vite build writes `dist-vite/` (`scripts/build-vite.sh`) and Netlify never runs it.
- **The nonce:** Vite writes `<script type="module" crossorigin src="/bundle/…">`, which the edge function's `<script` match stamps like any other. Vite's `modulepreload` and stylesheet links are `<link>` tags; `'self'` covers them, as it covers the preload links `scripts/modulepreload.mjs` writes today. When a lazy chunk loads, Vite's helper adds preload links from the same site. No change to `script-src` or `inject-env.js` is expected; if one is, it goes in the edge function and `tests/csp-directives.test.js`, never as a looser policy.
- **The Supabase URL and key** are still filled in per request: they live only in the page, never in a script, so a hashed file carries no setting.
- **Caching:** `netlify.toml` gives `/bundle/*` `public, max-age=31536000, immutable`. Pages stay `no-cache`; the copied files keep today's rules.

## The Service Worker

- **The install list from Vite's manifest.** `build.manifest: true` writes `dist/.vite/manifest.json`: for each entry, its file, its imports, its CSS and its dynamic imports. `scripts/sw-precache.mjs` walks that from the five entries and takes in every file reached, the `import()` chunks included, instead of walking the source's import graph. It still reads the pages for the tags Vite does not own (the classic files, icons). `sw.js`'s hand-written list loses the on-demand app files that became chunks, and `tests/sw-precache.test.js` fails if any address on the list is missing from `dist/`, because one missing file fails the whole install.
- **Fingerprints and the release tag are unchanged.** A chunk whose bytes did not change keeps its name, so the next install copies it from the last cache, as `sw-fingerprints.mjs` does today. The worker's guard (a page gets saved files only when it names this release) stays as written.
- **Moving an installed app from old names to new.** The switch release's worker installs a list of new names. Until its install has finished and been recorded, the old worker serves the old page and the old files from the old cache, so an offline start in between opens the old release whole. When the new worker takes over, `shared/auto-update.js` reloads at the next quiet moment as it does after any release, and the page comes up with the new names from the new cache. A tab still open on the old release may ask for an on-demand file it has not loaded yet; so the switch release also carries the old source tree at its old addresses, as today's build does, and the release after it drops them.
- **After the switch, a tab left open across a release** that asks for a chunk the new release has dropped gets a failed import. Vite fires `vite:preloadError` for it; `shared/auto-update.js` listens and reloads, through the same check that nothing unsaved is lost. The student page has no worker; its handler reloads only when nothing typed is unsent, and slice 3 checks what the page keeps across a reload.

## The Help Site and the Curriculum Bank

Unchanged. `scripts/build-help.mjs` still runs in `scripts/build.sh` and its pages, fragments, pictures and videos are copied into `dist/help/`; they load no app module. The curriculum bank is built by hand (`scripts/build-curriculum-bank.mjs`) and its output committed, so the build only copies it. Either can move into Vite later; nothing gains from it now.

## Tests

- **Vitest keeps loading the source.** `loadModule()` imports a source file; `appSource()` reads one. Neither changes, and no unit test needs a build. Tests that read the built site (`tests/sw-precache.test.js`, `tests/sw-fingerprints.test.js`, `tests/modulepreload.test.js`, the release-tag tests) gain Vite cases; `tests/modulepreload.test.js` and its script go when the old build does.
- **Playwright runs against either build.** `scripts/e2e-server.mjs` serves `FV_DIST` (default `dist`) through the same edge function, and `FV_BUILD=vite` makes `playwright.config.js` run `scripts/build-e2e.sh --vite`, which fills in the same dummy credentials. No spec changes; a spec that names a file by its source path (a wait for `/teacher/page-reports.js`) is changed to wait for what the screen shows.
- **CI.** Thirty-two shards already fill the account's 40 jobs, so the Vite build does not run on every pull request. A non-gating workflow runs every browser spec against `dist-vite/` each night and on any pull request that changes the build, the worker, a page or `vite.config.js`. `browser-tests` keeps gating on the old build until the switch, then gates on the Vite build.
- **Speed.** `scripts/perf-ab.mjs` gains a mode that times the two builds of one commit on one runner (`e2e-perf/speed.spec.js`, six rounds).

## Size, Debt Counts, the Globals Lint

`scripts/size-limits.mjs`, `scripts/debt-counts.mjs`, `scripts/lint-globals.mjs`, ESLint and the type checks read the source and never `dist/`. `dist-vite/` is added to `.gitignore`, `.prettierignore` and ESLint's ignores beside `dist/`.

**A new budget for each page:** the bytes (brotli) and the number of files a page downloads to open, read from Vite's manifest: the entry, its static imports and its CSS. One file per page in `tests/bundle-budget/<page>.json` (`{ "bytes": …, "files": … }`), so two pull requests never edit one line. `scripts/bundle-budget.mjs` checks them after the Vite build and `--update` lowers one; raising one is by hand, with a reason in the pull request, as for the size limits. On-demand chunks count against the page that opens them only when they load.

## Demo Mode, the Outbox, Sentry

- **Demo Mode** is in the bundle like any other code: `?demo=1` and `shared/seed-data.js` work the same. Every Demo Mode spec runs against both builds. Loading the sample class only in Demo Mode, with `import()`, would shrink every signed-in teacher's first load; it is a separate change after the switch.
- **The offline outbox** keeps its data in IndexedDB, which a release does not touch, and its code is the same code. The offline specs (`e2e/loading-on-demand.spec.js`'s offline check, the Dashboard with the network off) run against both builds.
- **Sentry.** Minified files make a stack trace unreadable without source maps. A map holds only source code, never student data, and the repository is public, so a map reveals nothing new. Two ways, Colin's call (below): serve the maps beside the files, where Sentry fetches them and no token is needed; or upload them to Sentry from the build (the Sentry plugin already in `netlify.toml`, with a token in Netlify's settings) and leave them out of `dist/`. Either way `.map` files are never on the worker's install list, and Sentry's scrubbing in `shared/sentry-init.js` is unchanged.

## The Safety Net

The script-tag build stays the one Netlify deploys until the Vite build is shown to be the same:

1. The same pages: the five entries and every copied page and file answer at the same addresses (a test compares the two `dist/` trees' page lists and the addresses the app loads by text).
2. Every browser spec green against both builds, at one commit, twice in a row.
3. `perf-ab` timing the two builds: no page slower, by the medians of every round.
4. The WebKit specs (student, teacher, phone) green against the Vite build.
5. Colin opens the student page and the phone app on a real iPhone from a Netlify branch deploy of the Vite build, signs in, and goes offline and back.

Then the switch pull request (slice 5), which Colin approves; it ships as a release, on his word. The old build path is removed only after that release has been live a week with no new Sentry errors.

## Slices

Each is one pull request that leaves the app working and every test green. Hours are builder time, including the checks in `docs/testing.md`.

| #   | Slice                                                                                                                                                                                                                                                                                                                                                                                                           | Files                                                                                                                              | Hours |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----: |
| 0   | **Decision and plan.** This pull request.                                                                                                                                                                                                                                                                                                                                                                       | `docs/decisions/2026-12-11-vite.md`, this file                                                                                     |   1.5 |
| 1   | **Vite builds `dist-vite/` beside the current build.** `vite` as a direct dependency at the version Vitest uses; `vite.config.js` with the five entries, `assetsDir: 'bundle'`, the manifest, the measured target; `scripts/build-vite.sh` with the copy step. Tests: the start condition (no classic file off the list), inline scripts byte for byte, every address loaded by text present. No deploy change. | `package.json`, `vite.config.js`, `scripts/build-vite.sh`, ignore files, `tests/vite-build.test.js`                                |     8 |
| 2   | **Browser specs against both builds.** `FV_DIST` and `FV_BUILD=vite`; the nightly and build-change workflow; `perf-ab` comparing two builds of one commit; specs that wait on a source path changed to wait on the screen.                                                                                                                                                                                      | `scripts/e2e-server.mjs`, `scripts/build-e2e.sh`, `playwright.config.js`, `.github/workflows/`, `scripts/perf-ab.mjs`, a few specs |     6 |
| 3   | **The worker from Vite's manifest.** `sw-precache.mjs` reads the manifest for the Vite build; the hand list loses files that became chunks; `/bundle/*` cached for a year; `vite:preloadError` through `auto-update.js`, and the student page's own; the offline specs against both builds.                                                                                                                     | `scripts/sw-precache.mjs`, `sw.js`, `netlify.toml`, `shared/auto-update.js`, `s/`, their tests                                     |    10 |
| 4   | **Bundle budgets.** One budget file per page, the test, `--update`; and Sentry's maps the way Colin picks.                                                                                                                                                                                                                                                                                                      | `scripts/bundle-budget.mjs`, `tests/bundle-budget/`, `vite.config.js`, `netlify.toml`                                              |     4 |
| 5   | **The switch** (Colin's call, then a release on his word). The safety net's five checks recorded in the pull request; `scripts/build.sh` runs Vite; the switch release still carries the old source tree; `browser-tests` gates on the Vite build.                                                                                                                                                              | `scripts/build.sh`, `.github/workflows/ci.yml`, `docs/ARCHITECTURE.md`, `docs/testing.md`                                          |     4 |
| 6   | **Remove the old path,** a week after the release: the copied source tree, `scripts/modulepreload.mjs` and its test, the graph walk in `sw-precache.mjs`, the two-build switches in the e2e scripts.                                                                                                                                                                                                            | `scripts/`, `tests/`, `playwright.config.js`                                                                                       |     3 |

**Total: about 36 hours of builder time, in seven pull requests.** Slices 1 to 4 change nothing that is deployed, so they can run while feature work goes on.

## Risks

- **A file loaded by its address goes missing.** A worker, a data file or a vendor library that is not copied fails only when used, often offline. The address test in slice 1 and the install-list test in slice 3 hold it.
- **Minifying renames things.** Code that reads a function's `.name`, or a global by a name built from text, breaks when the minifier shortens names. Slice 1 searches for both and keeps names where one is found; the browser specs against the Vite build are the proof.
- **Load order.** Vite runs modules in the order the standard says, the same order the browser uses today. The classic files before the first paint keep their tags and run first, as now. The modules plan's test for load-time import cycles stays.
- **A tab open across a release** (above). The switch release carries the old files; after that the reload on `vite:preloadError`. If Sentry still shows failed imports after a release, the next step is keeping the previous release's `bundle/` files in each deploy.
- **CI time.** A second full browser run would double machine time and queue behind the 40-job cap, so it runs nightly and on build changes only until the switch.
- **A new dependency in the build.** Vite is already installed for the tests, at a pinned version through `package-lock.json`. The build runs on Netlify with the same lock file.

## What Colin Decides

1. **Start when the modules move is finished,** or wait for the bridges to come off too (modules plan slice 11). Recommend: start after slice 10 (as rewritten Dec 13 2026, "Slice 10, As It Runs" in the modules plan); the bridges do not block a build.
2. **Sentry's maps.** Recommend serving them beside the files: the source is public, no token to keep, and Sentry reads them itself. The other way is uploading them from the build and leaving them off the site.
3. **The switch,** after the safety net's five checks, including his own check on a real iPhone. Then the release that ships it.
4. **The budgets' starting numbers:** recommend the Vite build's own numbers at slice 4, so they can only fall.
