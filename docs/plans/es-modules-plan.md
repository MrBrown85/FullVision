# Move to the Browser's Own Modules: Plan

**Status: proposed, not approved.** Written overnight on Dec 9 2026 from a tech-debt audit. Nothing here is built. Colin decides whether it starts; merging this file approves nothing.

**Update, Dec 13 2026 (Colin: "Remove stale instructions for slice 10 … so we can make sure it's the most updated version that we run"):** slices 0 to 9 are built and released, slice 9's on-demand loaders last (the desktop's and shared files' in #2710, the student page's in #2713, both in release #2715). Slice 10 below is rewritten as it will run: see "Slice 10, As It Runs". Where this file and that section differ about slice 10, that section wins.

**In one line:** stop sharing code through global names and tag order, and let each file say what it uses (`import`) and what it offers (`export`), the way every current browser already supports. This plan adds no bundler. Since 2026-12-10 that is no longer a rule: whether to add one is decided when this move is finished (`docs/decisions/2026-12-10-no-bundler-rule-removed.md`).

A **module** is a file loaded with `<script type="module">`. It sees only the names it imports, and other files see only what it exports. A **classic script** is what every app file is today: its top-level names, and anything it puts on `window`, are visible to every later file on the page.

## Why

Several debts on the Board have one cause: every file reaches every other file through a global name, and that only works if the files run in the right order.

- A file that needs another checks `typeof Name` first, in case it has not loaded (card cq-modules).
- Copying a helper is easier than sharing it, because sharing means a new global and a slot in four load-order lists (card cq-helpers). Tonight's #2511 moved helpers into `shared/data-utilities.js` as more globals: the symptom, not the cause.
- The type check cannot see where a name comes from, so 475 hand-written declaration files describe the globals, most as `any`.
- `teacher/app.html` and `tests/setup.js` are load-order lists that every new file edits, so they stay merge hot spots (`docs/decisions/2026-12-01-conflict-proof-shared-files.md`, "What it does not change").

## Where Things Stand

Measured on main at `fc94132f9`, Dec 9 2026. (The audit's numbers were a day older; these are current.)

- **Script tags:** `teacher/app.html` 487, `teacher-mobile/index.html` 188, `s/index.html` 172, `login.html` 8, `health.html` 4. None is `defer`, `async` or a module. Each page also has one or two inline scripts, which only set `window.__ENV` and register the service worker.
- **App files:** 703 (`shared/` 174, `teacher/` 344, `teacher-mobile/` 50, `s/` 135), about 336,000 lines.
- **How a file shares names:** 369 files set `window.X =` (439 assignments, 426 names), mostly as `window.X = (function () { … return {…}; })()`, a wrapper that runs once and hands back an object. Another 113 files declare 2,367 names at the top level (1,880 of them functions, as in `shared/html.js`), which are global without saying so.
- **Names one file changes for another:** 31. `COURSES` is declared in `shared/data.js` and reassigned in `shared/data-landing.js`; `teacher/calc-scale.js` resets 13 of `calc.js`'s caches. A module cannot do this; each needs a setter.
- **Handed over by `configure()`:** 55 files split out of a bigger one receive its functions through a call, because they share no scope.
- **`typeof` load checks:** 1,439 (`npm run debt`). 1,071 are for 346 app names (`COURSES` 52, `clearProfCache` 27, `BuildFlags` 22, `courseToday` 22). 368 are for browser names (`document`, `window`, `navigator`) that the unit tests leave out; those stay.
- **Copied helpers:** 170 (226 before #2511). `esc` alone is written out 9 times.
- **Type declarations for globals:** 475 files in `types/globals/`.
- **Inline handlers:** none. There is no `onclick=` in any page or built string; the 959 `data-action` buttons are dispatched by listeners. So no HTML needs a global, which removes the usual blocker.
- **Loading on demand:** `teacher/router.js` `_onDemand` loads Reports' 40 files, two Assignments files and three features (`withScripts`) by adding script tags; 16 other files add a script tag for one library or data file.
- **Unit tests:** `tests/setup.js` runs 446 app files into Node's global scope with `vm.runInThisContext`, in page order; `tests/setup-mobile.js` 49 more. 266 test files read an app file's text and run it themselves, 11 of them in a separate `vm` context with a stand-in `window`. Code with `import` or `export` cannot run that way.
- **Tools that read app files as classic scripts:** `scripts/debt-counts.mjs`, `scripts/size-limits.mjs`, `scripts/lint-globals.mjs`, the `scripts/split/` tools, `eslint.config.mjs` and five test helpers all parse with `sourceType: 'script'`. Each would fail on a module.
- **Security policy (CSP):** `netlify/edge-functions/inject-env.js` allows scripts from `'self'`, the per-request nonce and Sentry's two addresses, and stamps the nonce on every `<script>`. It does not use `'strict-dynamic'`.
- **Service worker:** `scripts/sw-precache.mjs` adds every file the three teacher pages load by a tag to the install list at build; `sw.js` names the on-demand files by hand. Scripts are served `max-age=0, must-revalidate`. The student page registers no worker.
- **Speed:** `e2e-perf/speed.spec.js` (Actions, Speed) records load and click times on a 30 × 60 class at a quarter-speed CPU after each merge; it never fails a merge.

## The Target

Each app file is a module. It imports what it uses by a relative path ending in `.js`, and exports what it offers. Each page has one module tag (its entry), the few scripts that must run before the first paint, and the vendor libraries. The build adds a `<link rel="modulepreload">` for every file the entry reaches, so the browser fetches them all at once, as it does today.

A real small file, `teacher/dash-bulletins-strip.js` (39 lines), before:

```js
// @ts-check
window.DashBulletinsStrip = (function () {
  'use strict';
  function html(cid, m, pageOffLine) {
    /* … esc(pageOffLine) … */
  }
  return { html: html };
})();
```

It needs `esc` to have loaded first (`shared/html.js`, a tag earlier), a tag in `app.html`, a `load()` line in `tests/setup.js`, and `types/globals/teacher/dash-bulletins-strip.d.ts` declaring `DashBulletinsStrip: any`.

After, while its one caller (`teacher/dash-bulletins.js`) is still a classic script:

```js
// @ts-check
import { esc } from '../shared/html.js';

export const DashBulletinsStrip = (function () {
  'use strict';
  function html(cid, m, pageOffLine) {
    /* … unchanged … */
  }
  return { html: html };
})();

window.DashBulletinsStrip = DashBulletinsStrip; // bridge until dash-bulletins.js imports it
```

Three lines changed; the body is untouched, so a feature pull request on the same file rarely conflicts. When `dash-bulletins.js` becomes a module it writes `import { DashBulletinsStrip } from './dash-bulletins-strip.js'`, and the bridge line, the tag, the `setup.js` line and the declaration file are deleted. The type check then knows the real type of `html()`.

The wrapper function stays. Taking it out would re-indent every line and conflict with every open pull request on the file, for no gain.

## The Bridge

Modules and classic scripts live side by side for the whole move. Four rules keep the app working at every step.

1. **One queue.** A module tag always runs after the page has been read, like `defer`. A classic tag without `defer` runs at once, so it would run before every module. Slice 0 adds `defer` to every classic tag, which puts classic and module tags in one queue that runs in page order. Then any file can switch to `type="module"` in place and still run in the same order. The scripts are already at the end of each page, so `defer` moves nothing a teacher sees. The exceptions stay as they are: `shared/sentry-init.js` (catches errors from the start), `shared/motion-safety.js` and `shared/device.js` (before the first paint), and `vendor/supabase.min.js`.
2. **A module keeps its old global name** (`window.X = X`, or `Object.assign(window, { esc, icon16 })` for a file of plain functions) until no classic file reads it. Classic files keep working with no edit. A name another file changes (the 31) becomes a getter and setter on `window` during the bridge, then an exported `setX()`.
3. **The type check follows the bridge.** A module's declaration file becomes one line that points at the real type, `declare var esc: typeof import('../../../shared/html.js').esc;`, so classic files are checked against the real function. It is deleted with the bridge.
4. **The tests follow the bridge.** `tests/setup.js` imports a module instead of running its text, and the module's bridge sets the same globals, so most tests change nothing. A test that runs a file's text itself goes through one helper, `appSource(file)`, which hands back a module's text with its `import` lines and `export` words taken out. That is safe only while every import is also a global, which the bridge guarantees. Tests move to real imports when the bridge comes off.

**Order:** leaves first. `shared/` helpers that use nothing else, then `calc.js`, then the data layer, then the pages: the phone (smallest, so a whole page is proved early), the student page, the desktop. A file can become a module only when the files it uses at load time are ahead of it in the queue, which rule 1 already gives.

**What stays classic:** the vendor libraries, `curriculum_data.js`, `sw.js`, the two workers and the files they load with `importScripts` (`shared/audio-squeeze-*.js`, `shared/scan-label-look.js`), and the three scripts above that run before the first paint. The data banks and `shared/seed-data.js` become modules late, as plain `export const`.

## Slices

Each is one pull request (or a few, where it says so) that leaves the app working and every test green. Hours are builder time, including the full checks in `docs/testing.md`.

| #   | Slice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Files                                                                                                                                               | Hours |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----: |
| 0   | **One queue.** `defer` on every classic tag but the four exceptions. Tests that read tags accept the attribute. Every browser spec, WebKit for the student page, one Speed run to compare.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | the 5 pages; about 15 tests and `scripts/lint-globals.mjs` that read tags                                                                           |     3 |
| 1   | **Tools read modules.** Parse module files as modules in the debt counts, size limits, globals lint, split tools, ESLint and the test helpers. `tsconfig.json` gains `"module": "esnext"` and `"moduleResolution": "bundler"`. `tests/setup.js` gains `loadModule()`, and `appSource()` replaces reading app text in the 266 tests (mechanical).                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `scripts/debt-counts.mjs`, `size-limits.mjs`, `lint-globals.mjs`, `scripts/split/*`, `eslint.config.mjs`, `tests/helpers/*`, `tsconfig.json`, tests |     8 |
| 2   | **Pilot.** `shared/html.js` exports `esc`, `icon16` and `ICON16_GRIP` and bridges them; it is a module tag on all four pages that load it. `teacher/dash-bulletins-strip.js` imports `esc` and is read by the classic `dash-bulletins.js` through the bridge. Proves each check below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `shared/html.js`, `teacher/dash-bulletins-strip.js`, 4 pages, `tests/kept-file.test.js`, `tests/loading-screen.test.js`, 2 declaration files        |     5 |
| —   | **Checkpoint.** Colin reads the pilot's numbers and decides on the rest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                                                                                                     |       |
| 3   | **The converter.** `scripts/modules/convert.mjs FILE`: finds what the file offers that others use (as `scripts/split/map.mjs` does), adds `export`, the imports and the bridge line, rewrites the declaration file and swaps the tag. `--prove` checks the exported names equal the old globals. `cut.mjs` learns to cut into a module.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `scripts/modules/`, its tests                                                                                                                       |     6 |
| 4   | **`shared/` leaves,** about 100 files that use only each other, in four batches.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `shared/` less `data*`, `calc.js` and the classic exceptions                                                                                        |    16 |
| 5   | **Grade math.** `shared/calc.js` and `teacher/calc-scale.js`; the 13 caches cleared from another file get one exported clear function. No formula changes, but a cache cleared wrongly shows a stale grade, so this one is Colin's review (CLAUDE.md rule 2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `shared/calc.js`, `teacher/calc-scale.js`                                                                                                           |     6 |
| 6   | **The data layer.** First the shared state the 66 `data*.js` files change for each other moves onto one object (`scripts/split/state.mjs` does this already), then four batches. `offline-queue.js` and `supabase.js` with them.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `shared/data*.js`, `offline-queue.js`, `supabase.js`                                                                                                |    20 |
| 7   | **The phone.** Two batches. Its entry module is the first page of slice 10.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `teacher-mobile/` (50)                                                                                                                              |     8 |
| 8   | **The student page.** Four batches; checked in WebKit and on a real iPhone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `s/` (135)                                                                                                                                          |    16 |
| 9   | **The desktop.** Eleven batches by area. Reports' 40 files get one entry that `withScripts` loads with `import()`; the 16 other files' script loaders become `import()` where they load an app file. As built (Dec 11): no entry file; each module in a router list has its own literal `import()` in `teacher/router-imports.js` (so a build can follow it), run in the list's order, which keeps Try Again's resume from the file that failed. The student page's loaders (Dec 13) each `import()` their file by a literal path too; its grade files are preloaded together and run in their list's order, and a retry imports `?retry=N`.                                                                                                                                                                                   | `teacher/` (344), `teacher/router.js`                                                                                                               |    44 |
| 10  | **Entry points.** One module tag per page, made by a script and proven, three pull requests (the phone, the student page, the desktop). See "Slice 10, As It Runs" below. As built (Dec 15, the phone): `scripts/modules/entry.mjs` wrote `teacher-mobile/entry.js` (189 imports in page order); `shared/entry-guard.js`, a classic tag before it, shows Could Not Open with Try Again. `--dry` finds the other four pages ready. As built (Dec 15, the student page): `s/entry.js` (169 imports in page order); the guard's tag there says `data-fv-words="student"` (`entry-page.mjs` `GUARD_WORDS`), so it speaks in a student's words and draws its own screen outside `#app`; the page loads no Sentry (student-page-build-plan.md), so its failure path reports nothing; the slice 9 loaders' `import()`s are unchanged. | the 5 pages, the generator, `tests/setup*.js`, `shared/loading-screen.js`, `scripts/perf-ab.mjs`, `docs/ARCHITECTURE.md`'s boot list                |     8 |
| 11  | **Bridges off,** in batches as callers finish: `window.X` lines, declaration files, `typeof` checks, `configure()` handovers, copied helpers; tests move to real imports.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | all                                                                                                                                                 |    30 |

**Total: about 170 hours of builder time, in about 40 pull requests.** Slices 0 to 2 are 16 hours. A safe stopping place is after slice 6: every shared helper can then be imported, and new files are modules.

### What the Pilot Proves

- **CSP:** the browser specs run against the production edge function (`scripts/e2e-server.mjs`), so a blocked module fails them. `'self'` already covers module tags, `import` and `modulepreload` from this site; the nonce is stamped on module tags too. No change to the policy is expected; `tests/csp-directives.test.js` stays as it is.
- **Offline:** `e2e/loading-on-demand.spec.js`'s offline check, plus one new check that the Dashboard opens with the network off after the worker installed. A module tag is still a tag, so the precache list picks it up unchanged until slice 10.
- **Tests:** the whole unit suite, with `html.js` loaded as a module and its text read through `appSource()`.
- **Type check:** `npm run typecheck` and the ratchet, with `esc` typed from the module.
- **WebKit:** the student page's WebKit specs (`FV_WEBKIT=1`).
- **Speed:** one Speed run against the run before it.

## Slice 10, As It Runs

Rewritten Dec 13 2026, after the council's engineers reviewed it. It replaces every earlier description of slice 10 in this file.

**Already built** (with earlier slices): `scripts/modulepreload.mjs` writes each page's `modulepreload` list from the import graph into `dist/` only, and `scripts/sw-precache.mjs` walks the same graph for the worker's install list. Vite deletes both later ([`vite-plan.md`](vite-plan.md), slice 6), so slice 10 adds nothing to them.

When Vite comes, the student page's grade-file retry (`s/app.js` `whenGradesAreIn`, `import(path + '?retry=N')`) names a source path a build does not emit, so it needs handling then.

**Before it starts:** slice 9's on-demand loaders have merged, and `shared/login-auth.js` is a module (moved from the root and converted Dec 13 2026), so the sign-in page is no special case.

**How it is made: by a script, never by hand**. A generator turns each page's module tags into one entry module that imports the same files in the same order, and rewrites the page to load that one entry. It can be re-run on a fresh `main`, so a conflict on a page is solved by running it again. It refuses, with a code and the next step, what it cannot prove safe: a classic file between modules that reads an app name as it loads, an import cycle that does work as it loads, a tag it does not recognise. A refusal becomes a rule with its tests, as `scripts/modules/rules.mjs` does for the converter. The classic files that stay (the vendor libraries, the three scripts before the first paint, the workers' files) keep their tags ahead of the entry.

**Three pull requests, one page each,** in this order: the phone (`teacher-mobile/index.html`), the student page (`s/index.html`, checked in WebKit and on a real iPhone), the desktop (`teacher/app.html`). `login.html` and `health.html` go with whichever pull request finds them ready. They release when Colin says, together or apart: no day between pages is required (Colin, Dec 14: "we don't care about the 'one release per day' thing"; it was Claude's proposal, not his).

**What each pull request proves:**

- **The same files, the same order.** A unit test reads the entry and the old tag list and fails if they differ.
- **The same run order in the browser.** A spec records the order the page's modules run, on the old page and the new one, and fails if they differ.
- **One failed file does not leave the logo hopping.** With one entry, a file that fails to download stops every file. The entry tag gets a failure path: the "couldn't open" screen with Try Again, and a report to Sentry. A spec blocks one file and checks that screen.
- **One module tag, with the nonce.** A test reads each built page: exactly one module tag, and it carries the per-request nonce. The content policy does not change.
- **Not slower.** `scripts/perf-ab.mjs` compares the old page and the new on one runner, about 20 rounds, with a slowed CPU and with a slow network. It reports the median and the slowest round in milliseconds and in percent. The median may not rise more than 5% (decision 3).
- Everything `docs/testing.md` asks, and every browser spec, as for any batch.

**Early files** (added Dec 15 2026, the plan owner's call; Colin: "teachers might not have good wifi"). With one entry nothing runs until the last file has arrived: on Fast 3G the desktop showed the logo without its line for about 82 s (the phone for most of its 32 s load), and the outbox's IndexedDB and the session's restore started only at the end. So a page named in `scripts/modules/entry-page.mjs` `EARLY` also gets an early list beside its entry (`teacher-mobile/entry-early.js`): its first files, through the one `EARLY` names (the phone's: through `shared/supabase.js`, six files). The guard's tag names it (`data-fv-early`), and the guard, a classic script, starts it with `import()` the moment it runs; the entry still imports every file, the early ones first, and the browser runs each module once, so the order is the entry's and DOMContentLoaded and `load` still come after every file. What it does today: the early files run as soon as they and the guard have arrived, which is early when one late file is slow (the browser specs hold one back), but on a bandwidth-limited cold load is still near the end, because the built page asks for its 206 `modulepreload` links (the early files' own imports among the last, since `scripts/modulepreload.mjs` lists the graph level by level) before the classic scripts at the end of `<body>` that come before the guard (`vendor/supabase.min.js`, 167 KB). Measured on Fast 3G, cold (the #2729 review, Dec 15): the phone's line and session started at 34.4 s, as the last file arrived; the page with one tag per file was as late (33.4 s), so this is no step back; with the early files' whole graph first and those classic scripts asked for first, 6.7 s. Fixing the built page's request order is the next step (`claude/early-files-request-order`). The generator refuses an early list that pulls in a file the page lists later, a page that goes on after its module tags, and a classic `defer` file that shares a name with an early file (`scripts/modules/entry-early.mjs`); `--prove` checks the list is the entry's first files. The student page has none: it starts nothing early (its first frame is its own HTML, its line starts when `s/student.js` draws, and it has no outbox or session). The desktop takes the phone's list when it gets its entry.

The other way was tried first and must not be tried again: an entry that imports the early files and then the rest with `import('./entry-rest.js')` runs the rest after DOMContentLoaded, `load` and the first `pageshow` in both Chromium and WebKit, even with a `modulepreload` link. Files that listen for those as they load would never hear them: `shared/data.js` would never resume a waiting upload of student work or a handout, the app badge would never connect, and the phone's service worker would register in the middle of the downloads.

**Unit tests do not import a page's entry.** An entry starts the app (`teacher/router.js` ends with `Router.boot()`), so `tests/setup.js` keeps loading the modules as it does now, reading the list from the entry instead of from its own lines.

**Each pull request also** updates `docs/ARCHITECTURE.md`'s boot list for its page.

## Guards

- **New files start as modules.** A new count in `scripts/debt-counts.mjs`, "App files that are classic scripts" (703 today), may only fall, like the other eight. A new classic file raises it and fails the pull request. Splitting a classic file makes the new part a module (`cut.mjs --module`, slice 3), so splits stay green.
- **The share is shown.** `npm run debt` prints the line as "N of 703 files are still classic scripts", so the Board can show progress.
- **The old counts fall by themselves.** A `typeof` check for a name the file now imports is a lint error in a module (ESLint's `no-undef` with no globals for module files), so the converter removes it, and cq-modules falls. When a helper can be imported, `npm run debt`'s copied-helpers count shows each copy removed.
- **Load order is checked.** A unit test fails when a module tag comes before a classic tag it reads at load time, and when the import graph has a cycle that does work at load time (a cycle that only calls functions later is fine).

## Risks

- **Offline and the service worker.** A module that imports a file the worker did not save fails as a whole. `sw-precache.mjs` walks the import graph from each page and each on-demand entry (built), and `tests/sw-precache.test.js` fails if a reachable file is missing. From slice 10 a page loads one entry, so a file that fails to load stops the whole page: slice 10 gives the entry a failure path ("Slice 10, As It Runs"). The worker's rule that a page never mixes two releases' files is unchanged.
- **The CSP nonce.** None expected (above). If the pilot shows one, the fix is in the edge function and its test, not by loosening `script-src`.
- **Rewriting the test harness.** The largest hidden cost. The bridge and `appSource()` keep the 266 tests that run app text working, so no test is rewritten up front. Each is moved to real imports when its file's bridge comes off, in slice 11.
- **Load time.** A module's imports are found only after it is read, so a deep import chain would fetch one level at a time. The build's `modulepreload` list fetches all of them at once, as the tags do today, over HTTP/2 (one connection, many files at once). Repeat visits on teacher pages come from the service worker either way. The number of files does not change. The Speed run was compared at slices 0 and 2. Slice 10 is measured with `perf-ab`, the old page against the new on one runner, about 20 rounds with a slowed CPU and a slow network, because main against itself moves about ±5% in six rounds; it does not merge if the median rises more than Colin's limit (decision 3).
- **Merge conflicts with feature work** (about 300 pull requests a week). A conversion changes the first line, the import lines, one bridge line and one tag, never the body. Conversions are one lane: one batch open at a time, cut from fresh `main`, run overnight when fewer pull requests merge. New files arrive as modules, so the lists they would have edited stop growing. At the end, `app.html` and `tests/setup.js` stop being lists at all, which ends the two hot spots the Dec 1 decision had to leave alone.
- **Safari and iPhones.** Module tags work on every iPhone since iOS 11, and `import()` since 11.3. `modulepreload` needs iOS 17; an older iPhone still works and only loads more slowly. No import maps (iOS 16.4) and no top-level `await` (iOS 15), so nothing else needs a recent Safari. The student-page slice runs in WebKit and on a real iPhone, as `docs/testing.md` asks.
- **Strict mode.** A module is always strict. 589 of 703 files already say `'use strict'`; the type check already rejects a write to an undeclared name in all of them; six files pass `this` to their wrapper and change to `globalThis`.

## What Colin Decides

1. **Start, and how far.** Recommend: yes to slices 0 to 2 now (16 hours), then decide on the rest from the pilot's numbers. If yes then, go to the end, with slice 6 as the place to stop if it costs more than planned.
2. **The type count.** When a real type replaces `any`, `npm run debt`'s strict-type-error count can rise, because the checker sees more. Recommend: allow that rise when the pull request names it as this cause; the true count is the useful one.
3. **The speed limit for slice 10.** Load time on the 30 × 60 class may rise by no more than 5%, measured as the median of about 20 same-runner rounds (slowed CPU and slow network, "Slice 10, As It Runs"); above that, slice 10 waits and the preload list is fixed first.
4. **Pace.** Recommend: one conversion batch at a time, in its own lane, overnight, about two a night when main is green. Then the move takes about four weeks of nights without slowing feature work.

## What It Removes

| Count                                   | Today           | After            | Why                                                                  |
| --------------------------------------- | --------------- | ---------------- | -------------------------------------------------------------------- |
| `typeof` load checks (cq-modules)       | 1,439           | about 370        | the 1,071 for app names become imports; browser checks stay          |
| Copied helpers (cq-helpers)             | 170             | about 80         | a shared helper is imported, not copied; many small look-alikes stay |
| `window.X =` globals                    | 439             | a handful        | only what tests or the browser need, such as `__ENV`                 |
| Declaration files in `types/globals/`   | 475             | 0                | the type check reads real imports                                    |
| Script tags (desktop / phone / student) | 487 / 188 / 172 | about 10 / 8 / 6 | one entry each; the build writes the preload list                    |
| `load()` lines in `tests/setup.js`      | 446             | near 0           | each test imports what it uses                                       |
| Files handed names by `configure()`     | 55              | 0                | they import them                                                     |
| Names changed by another file           | 31              | 0                | each gets a setter                                                   |

The strict-type-error count moves both ways (decision 2). The `var` and `innerHTML` counts do not change; this plan does not touch them.
