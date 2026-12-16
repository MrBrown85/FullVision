# Testing a change

What to run before a pull request opens, and how to read the results. The merge and release rules themselves are CLAUDE.md rule 8; this file is the how. Every item here is here because skipping it once turned `main` red or failed a pull request.

## What gates a merge

A pull request merges only when both required checks pass: `test-and-format` (vitest, the innerHTML audit, the database drift check, Prettier) and `browser-tests` (Playwright, against the Vite build Netlify deploys). The browser tests run again on `main` after each merge, which catches two pull requests that pass alone and fail together.

The browser tests run on thirty-two machines, so one run is about 40 jobs with the unit shards, `checks`, `db-rules` and `e2e-flaky` beside them. Tests made in a loop on one line stay on one shard, so a long loop gets one `test(...)` line per part, as `e2e/student-text-size-sweep.spec.js` does for its groups; one line held about 27 minutes of tests until Dec 10, 2026. The account is on GitHub Pro, which runs at most 40 jobs at once (Dec 3 to 10, 2026: CI sat at 40 more than at any other count), so one run fills it and a second run waits for machines. `scripts/e2e-shard.mjs` deals the test locations out by their measured time from `scripts/e2e-shard-times.json`, so the shards finish together. The file goes stale as tests are added (Dec 10, 2026: it knew 1,280 of 2,419 locations, and the slowest shard ran about 5 minutes behind the median), so refresh it about once a week: `gh run view <green main run id> --log > log.txt`, then `node scripts/e2e-shard.mjs --refresh log.txt > scripts/e2e-shard-times.json`. A pull request that changes only `docs/`, top-level `.md` files, `migrations/local-test/` or `.claude/` skips the browser shards, and so does one the same-program proof passes on (below; `docs/decisions/2026-12-03-proven-types-skip-browser.md`); `browser-tests` still passes. `main` always runs them all.

Run the checks on your own computer first. A local run is several times faster than GitHub's runners and is the first signal; GitHub's run is the gate, not the place to find out.

## Before a pull request opens

Run each of these once. Not again and again, but once: the changed tests alone miss checks that look across the whole repo.

```bash
npm test                    # the whole unit suite
npm run typecheck           # full tsc, not only the ratchet
npm run typecheck:ratchet
npx playwright test e2e/<the spec for your change>.spec.js
```

The ratchet can pass while full `tsc` fails (a mixed-shape array literal in a checked file did it), so run both.

A browser spec that lands on the teacher app and then moves pages, reloads or runs code in the page calls `await appBooted(page)` (`e2e/app-booted.js`) first; `gotoApp` already does. The address reads /dashboard before boot's first draw, and that draw clears whatever the spec did (#2699). `tests/e2e-app-booted.test.js` fails a spec that skips it.

`npm run typecheck` also runs the strict ratchet (`scripts/strict-ratchet.mjs`, about 2 seconds): it counts `tsc --strict` errors per app file against `tests/strict-baseline/<path>.json` (`{ "errors": N }`, one file per source file). A file fails when it has more errors than its entry, or any errors and no entry, so new files and files already clean (`shared/calc.js` among them) must pass strict. A count that falls fails too, until its entry follows it down: run `node scripts/strict-ratchet.mjs --update` (it lowers entries, deletes one that reaches 0 and never raises one) and commit the changed files. Before Dec 16 2026 a fall passed, and entries drifted 104 errors above the real counts within a week of being lowered. Raising an entry is by hand, with a reason in the pull request.

CI also counts the eight code-quality debts on the Board (`npm run debt`: copied helpers, HTML built from text, fields read in both spellings, strict type errors, `clearProfCache()` callers, `typeof` load checks, CSS `!important`, `var`) and fails a pull request that raises any of them over main's. There is no baseline file: a count that falls stays down because the next change is compared with it. Moving code between files changes no count. If a count must rise, say why in the pull request and ask Colin. A ninth count, the names a module also puts on window (its bridge lines, `Object.assign(window, { … })` lists and getter-and-setter bridges), works the same way: new code exports a name and its readers import it, and nothing new goes on window.

### A pull request the proof passes on skips the browser run on the Mac

A type-check pull request (`docs/plans/typecheck-rest-plan.md`: a title starting `Type check:`) adds comments, casts and declaration files and changes no running code. When `node scripts/split/same-program.mjs --prove origin/main` passes on it (it proves the commit, read from git, so commit first; what is not committed is not proved), the program is the same and nothing is silenced, so no browser can behave differently: skip your browser spec and every browser spec that loads a file you changed, and say in the pull request that the proof passed. The rest of the list above still runs. GitHub runs the same proof on the pull request (the `changes` job) and, when it passes, skips the browser shards too; `main` still runs them all after the merge. A pull request that changes the proof's own files (`scripts/split/same-program.mjs`, `scripts/size-limits.mjs`, `scripts/typecheck-ratchet.mjs`), `package.json`, `package-lock.json` or `.github/` is never proved there and runs the shards. A pull request the proof does not pass on, for any file, runs the browser specs as usual.

### A batch of files becoming modules

A pull request that turns a batch of app files into modules (`docs/plans/es-modules-plan.md`; `node scripts/modules/convert.mjs --prove origin/main FILE…` passes on it) runs the unit suite, both type checks and the rest of the list above as usual, but on the Mac only the browser specs for the pages and features the converted files serve, plus `modules-pilot`, `loading-on-demand` and `smoke`, at `--workers=4` (Colin, Dec 10 2026). WebKit runs only when a converted file loads on the student page. GitHub's full run is the gate. Then the same-machine speed check ("Speed for loading changes" below, `perf-ab.yml`, which runs on the pull request by itself) decides auto-merge. A batch it finds slower than its base on every page is split into groups to find the files that cause it; the groups that match merge, and the rest wait as a draft with the numbers. `node scripts/modules/convert.mjs --survey shared` writes why each file is still refused to `scripts/modules/refusals.json`, on your Mac only: it is in `.gitignore`, because every batch rewrote it and two batches always conflicted on it. Nothing reads it but the next `--survey`; say what it found in the pull request instead.

### Proving a pull request changes comments only

For a pull request that only adds or edits comments (JSDoc types, notes), run `node scripts/prove-comments-only.mjs origin/main` on your branch, or name files after the ref. It compares against the merge base with the ref, parses each changed `.js` file then and now with espree, ignores positions and comments, and exits 1 naming any file whose code changed. An added or deleted file in an app folder (`shared`, `teacher`, `teacher-mobile`, `s`) fails it; a new test or script file is allowed and reported as not checked. Start the pull request's title with "Comments only" and CI runs the proof (the `checks` job) and fails the pull request if any code changed. Its test is `tests/prove-comments-only.test.js`.

### A new file must be registered

- A new app file builds its HTML with `` html`…` `` and `setHtml`, not `esc()` and `innerHTML` (`docs/screens.md`); `tests/html-template-guard.test.js` fails otherwise. A file moved over comes off `tests/html-template-baseline.json` with `node scripts/html-template-guard.mjs --update`.
- A new JavaScript file starts with `// @ts-check`. That is all the type check needs: `tsconfig.json` reads the folders, not a list of files. Every app file is checked, so `npm run typecheck:ratchet` fails on one without that first line (the data banks and the demo class are the only exceptions).
- A file a page loads by a tag, or that a module imports at any depth, is precached by the build (`scripts/sw-precache.mjs`; on the Vite build, from Vite's manifest), so it needs no line in `sw.js`. The build also gives each page a `modulepreload` link for every module it runs (`scripts/modulepreload.mjs`, on the old build only; Vite writes its own). Only a file no page names by a tag (one loaded on demand, a picture, a font) is written into `sw.js`'s list; `tests/sw-precache.test.js` fails if one is missing, or if `sw.js` repeats a page's file.
- A new desktop file is an import line in `teacher/entry.js`, in run order: `teacher/app.html` has one module tag, and `tests/setup.js` loads the entry's list (less the files `tests/helpers/entry-files.js` names in `DESKTOP_LEFT_OUT`, then the on-demand ones in `DESKTOP_LATER`), so it needs no line there. `tests/setup.js` awaits between files, a turn of microtasks the browser's entry does not give (it runs every file in one go): a file that, as it loads, needs a promise another file settles passes the unit tests and fails in the browser, so the browser specs are what catch a dependency between files. The entry has no line limit, being a generated list (`docs/decisions/2026-12-15-generated-entries-no-line-limit.md`). `docs/ARCHITECTURE.md`'s shared list follows the desktop's run order (the page's classic tags, then the entry's imports), as a bullet, not a number, so nothing after it is renumbered (`tests/docs-sync.test.js` checks it). The sign-in page's files are imports in `shared/login-entry.js`, the health page's in `shared/health-entry.js`. A split (`scripts/split/cut.mjs`) of a module writes its new file's import line into each entry that imports the file it came from. A merge that conflicts on a page (`teacher/app.html`, `login.html`, `health.html`, or the two below): take the other side's page whole and run `node scripts/modules/entry.mjs <the page>`, which writes the page and its entry again with any new module tag in its place, and names any import only the entry had (put it back if your branch added it). For the phone: an import line in `teacher-mobile/entry.js`, in run order (the page has one module tag, and `tests/setup-mobile.js` reads the entry's list). A file added among the desktop's or the phone's first files (through `shared/supabase.js`) also goes in their early list (`teacher/entry-early.js`, `teacher-mobile/entry-early.js`): run `node scripts/modules/entry.mjs <the page>` after adding the import line and it writes the early list again (`--prove` and `tests/entry-generator.test.js` fail if the two lists differ). For the student page: an import line in `s/entry.js`, in run order (its one module tag; the student page's test context, `tests/helpers/student-page-context.js`, runs the entry's list).
- A new `Grader` action is listed in `tests/grader.test.js`, `tests/grade-return-data.test.js` and `scripts/differential/writers.mjs`.
- File and function size limits (`tests/file-size.test.js`, `tests/function-size.test.js`; DECISIONS "Size limits for new code") only shrink. A file at its limit means the new code goes in a new file. Each source file's limits are in its own small file, `tests/size-baseline/<its path>.json`; `npm run size -- --update` lowers them. Raising a number is a visible edit to that file with a reason in the pull request.
- Each page of the Vite build has a size budget: the brotli bytes and the number of files it downloads to open (its entry, its static imports and their CSS; on-demand chunks and `.map` files are not counted), in `tests/bundle-budget/<page>.json`. `tests/vite-build.test.js` fails a page over either number. The byte budget has headroom (the measured number plus 2%, rounded up to the next 1,000), so a line added to a page edits no budget; the file count is exact. After `npm run build:vite`, `npm run budget:vite` reports each page and, over budget, names the three biggest files; `node scripts/bundle-budget.mjs --update` lowers a byte budget once the page is more than 4% under it, and never raises one. Raising one is a hand edit to that page's file with the reason in the pull request.
- A module's globals for the type check go in `types/globals/<its path>.d.ts` (`teacher/grader-view.js` → `types/globals/teacher/grader-view.d.ts`), never in `types/globals.d.ts` (`tests/globals-split.test.js`).
- Two pull requests that each add a file still both touch the entry that loads it (`teacher/entry.js`, in run order). That list stays by hand because its order is the run order.

### Where a new entry goes

A list every pull request adds to makes two of them conflict, and each conflict costs a full CI run. These are one file per entry, so two pull requests never edit the same lines (`docs/decisions/2026-12-01-conflict-proof-shared-files.md`); `tests/docs-sync.test.js` fails if an entry is added to the old single file:

- A decision: `docs/decisions/YYYY-MM-DD-short-name.md`.
- What a feature is and where it stands: `docs/status/short-name.md`, the feature's own file, updated in the same pull request as the change.
- A release: `docs/releases/YYYY-MM-DD-N.md`, added by the next pull request to `main` after the release merges.
- A migration's rehearsal on the local harness: `migrations/local-test/sections/YYYY-MM-DD-short-name.md`.
- A file's globals and its size limits: `types/globals/<its path>.d.ts` and `tests/size-baseline/<its path>.json`, as above.
- A spec that runs in WebKit: a file `e2e/webkit/<student, teacher or phone>/<spec-name>.txt` holding the spec's name on one line (a pattern such as `student-card-[\w-]+` is allowed), not an edit to `playwright.config.js`. `tests/webkit-specs.test.js` fails on a file that names no spec.

### Layout and fit tests run in a wide font too

The Linux font on GitHub's runners is much wider than a Mac's, and so are the fonts on teachers' Windows laptops and Chromebooks. A fit or size assertion that passes on a Mac can fail there. Run each one twice: in the page's own font, and with a wide stand-in forced on:

```js
'*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
```

`e2e/gradebook-columns-line-up.spec.js` is one of the specs that does this. When the wide run fails, fix the layout, never the assertion, and show that the wide run fails on the old code. A fixed-width box that holds text needs its own check that the text fits inside it, not only that the bar fits. iPad widths in a layout spec include 744 (iPad mini) as well as 820 and 1024.

### Dates

Demo Mode's sample class (`shared/seed-data.js`) is dated from the day it is seeded, so a test that mixes it with fixed dates passes when written and fails later by the calendar.

- Date added work from `Date.now()`, never a fixed day.
- If a test sets a clock, seed the sample class after setting it.
- Take "today" the way the code under test does (the class's zone or the device clock), never `new Date().toISOString()`'s UTC day.
- Run new tests once with `TZ=UTC` before the pull request opens.

### Timing

A test that depends on timing (motion, drags, typing, anything read frame by frame) also runs with the CPU slowed four to six times, through a CDP session's `Emulation.setCPUThrottlingRate` (`e2e/panel-motion.spec.js` does it). Prove a timing fix with `--repeat-each=20 --workers=5` under the slowdown. A slowdown that changes what a teacher sees is a bug in the app, not in the test. In phone specs, wait for the swiper to settle (`settled()` in `e2e/phone-jump.js`) before reading the current card.

### Speed for loading changes

A change to how pages load (a module conversion, a script tag, an `import` or `export` line, a build script, `vite.config.mjs`, the preload or precache list, `scripts/modules/`) is timed by `.github/workflows/perf-ab.yml` on its pull request. It builds the merge commit and its base and runs `e2e-perf/speed.spec.js` on each, alternating, six rounds on one runner (`node scripts/perf-ab.mjs run`): every page at a quarter-speed CPU, then the phone and the student page loaded cold over a slow network (Fast 3G, `PERF_NET=fast3g`). Both sides are timed by the branch's copy of the speed spec. It comments a table of ready ms per page, the median and the slowest round, with the differences. It fails only when the branch is slower than the base by more than 10% on every page (medians of all rounds), or never draws a page the base draws; it is not a required check. Read its comment before the merge; a page slower by more than about 5% is worth a look. Run it by hand on a branch with `gh workflow run perf-ab.yml --ref <branch>` (inputs `base`, `head`, `rounds`), or on the Mac with two checkouts: `PORT=8391 node scripts/perf-ab.mjs run <base checkout> <branch checkout> <dir> --rounds 20 --port 8391`, then `node scripts/perf-ab.mjs report <dir> <base> <branch> <out.md>`. `scripts/perf-ab.mjs` decides what to time and writes the comment; its test is `tests/perf-ab.test.js`.

This replaces dispatching `perf.yml` for the branch and for `main` side by side: two runners differ by more than such a change does (Dec 10 2026: the same change read 33% slower, then 17% faster; on one runner it was within 6%, and `main` against itself within 4%). `perf.yml` still runs after each merge to `main` for the trend.

### The two builds

Netlify runs `scripts/build.sh` and publishes `dist/`: the Vite build (`scripts/build-vite.sh`; `docs/plans/vite-plan.md`, slice 5). The two required checks, the speed workflows and a plain `npx playwright test` all test that build. `FV_BUILD=old` runs the browser specs against the old build instead, the source tree copied as written into `dist-old/` (`scripts/build-old.sh`): `FV_BUILD=old PORT=8391 npx playwright test e2e/<spec>.spec.js`. The one switch is read by `scripts/build-e2e.sh`, `scripts/e2e-server.mjs` and `playwright.config.js` (`scripts/e2e-build.mjs`); any other value stops the run. `.github/workflows/old-build.yml` runs every Chromium spec against the old build nightly, and on a pull request that changes a build script, in 8 shards; it never gates, and a failed nightly run emails and opens no issue. The old build is the way back for as long as it exists: slice 6 removes it, its workflow and the source files the release still carries (`dist/.vite/carried.txt`).

`e2e/sw-upgrade.spec.js` builds both from one commit and moves an installed app from the old build to the Vite build and back: an offline start while the new worker is still installing opens the old release, the old tab then opens Reports from the old files the release carries, the page reloads at a quiet moment onto the new one (no message from the test: the worker's own `skipWaiting` and `clients.claim`, then `shared/auto-update.js`), opens offline from the new cache, and keeps the saved class. A third test signs in, leaves a write waiting in the outbox, and checks that the tab does not reload over it and that each build reads the same write back when the app is next opened. Run it in Chromium and WebKit (`FV_WEBKIT=1 npx playwright test e2e/sw-upgrade.spec.js --project=webkit-teacher`) for a change to either build script, `sw.js` or `shared/auto-update.js`. `FV_UPGRADE_FROM=<folder>` starts from a build made elsewhere, such as the live release's.

`FV_BUILT=dist npx vitest run tests/vite-build.test.js` runs the build's address test against the published folder, after `bash scripts/build.sh`. After a release, `node scripts/check-live-caching.mjs --expect-304 --expect-pages-ok` asks the live site: every page names the release `/sw.js` names, and every file in `bundle/` a page loads answers with exactly `public, max-age=31536000, immutable`.

A spec passes on both builds. It waits on what the screen shows, never on a source file's address or a script tag: the Vite build serves a page's code as a few files in `bundle/` under hashed names. `scripts/e2e-build.mjs` has the three helpers, and no spec reads `FV_BUILD` itself. A spec that holds, blocks or watches for one file loaded on demand asks `builtFile('teacher/rubric-bank.js')` for its address on the build under test, inside the test, never as the file loads (the list of tests is read before any build exists). `entryFile('teacher/app.html')` is the page's one entry file, for a test that fails a download the build has inside it. A test of something only source files have (the generated entry module, a mark or a tag per file, a throw added to one file) calls `needsSourceFiles(test, 'why')` and is skipped on the Vite build, so it runs only in the old build's nightly. Each skip is owed: the pull request that adds one says so. The service worker installs on both builds, so the offline and worker specs run on both (`e2e/sw-versions-server.mjs` serves the build under test, and its `servedAt` gives the file a source file is in). `node scripts/perf-ab.mjs run . . <dir> --builds old,vite --rounds 6` times the two builds of one commit.

### The student page

The student page also runs in WebKit (Safari's engine, shaped like an iPhone), 320 to 430 px wide: the `webkit-student` project in `playwright.config.js`, on with `FV_WEBKIT=1`. **GitHub runs it** (the `e2e-webkit` job in `ci.yml`, four shards, part of `browser-tests`, so it blocks a merge): on a pull request that touches `s/`, a `shared/` file `s/index.html` loads, `sw.js`, the build, `scripts/modules/`, the WebKit spec lists in `e2e/webkit/`, a spec they name, an `e2e/` helper, the Playwright config or the workflow; on `main` always. Run it by hand only when you are debugging it: `FV_WEBKIT=1 npx playwright test --project=webkit-student <spec>`. A run that names only WebKit projects drops the Chromium switches a spec passes to its launcher (`e2e/chromium-args.js`), because WebKit on Linux refuses them.

Linux WebKit draws in software and is several times slower than Chromium. The text-size sweep (`e2e/student-text-size-sweep.spec.js`, 152 tests, most of the time) is left out of the pull request's run and runs nightly (`.github/workflows/webkit-sweep.yml`, an issue labelled `webkit-sweep-failing` on a failure; the same sweep runs in Chromium on every pull request). The shards are dealt out by their own timings, `scripts/e2e-shard-times-webkit.json` (refresh it by hand as the Chromium file is). A test that is wrong only on Linux WebKit (a download's spaces turned to underscores, no microphone on the runner) takes the difference in its own setup and says why; a failure that is the page's own in WebKit stays an issue (label `webkit-student`) and is skipped in WebKit only with the issue's number. WebKit is not iOS Safari: a real iPhone is the only proof of address-bar, safe-area and text-size behaviour.

The `e2e/student-*.spec.js` specs answer the page from a fake `student-submit` function, so they prove the page looks and behaves right, not that it works: on Dec 10 2026 they all passed while the live database refused the function and no student could hand in work. `e2e-real/student/` proves it works: the real page, a printed card's code and password typed in, a photo handed in and unsent, a revision, typed work, a quiz, a reflection and a returned comment, each through the live function and checked from the teacher's side. A change to `s/`, `supabase/functions/student-submit/` or a migration the student page reads runs them before its pull request opens, when no one else is using the shared test account: `PORT=8392 npx playwright test --config=playwright.real.config.js e2e-real/student/` (setup: `e2e-real/README.md`). They also run nightly on GitHub (`.github/workflows/live-student.yml`), which opens an issue labelled `live-student-failing` on a failure.

### Unit-test traps

- linkedom has no capture phase, so a menu opened inside a click handler is closed by its own click-away. Open it with `contextmenu` in a unit test and test the click in Playwright.
- A CSS `var()` does not work in an SVG `stroke` attribute; use `style`.

### Mutation testing

Passing tests say the code does what the tests check, not that the tests would notice a mistake. Mutation testing measures that for the grade math: `scripts/mutate.mjs` plants one small bug at a time in `shared/calc.js` (`>= 86` becomes `> 86`, `+` becomes `-`, `??` becomes `||`, a condition is negated, a constant moves by one, a return is emptied, `Math.round` becomes `Math.floor`) and runs the grade-math test files on the changed text. A mutant some test fails on is killed. One every test passes on is a survivor: a rule nothing protects. Strings, console calls and error messages are never changed.

The whole file is about 4,400 mutants and some four to five hours on a Mac, so run it on GitHub: Actions, Mutation Testing, Run workflow (it also runs every Sunday night, BC time). It runs in eight shards side by side and merges them; the score and the twenty functions with the most survivors go to the run's summary, and the whole report is the `mutation-report` artifact. It reports and never gates: it never runs on a pull request and is not a required check. The repository is public, so anyone can download the artifact; it holds only places in `calc.js`, the lines around each change and the test files' names.

On a Mac, prove a change to the script on a sample: `node scripts/mutate.mjs --limit 100 --workers 3 --out /tmp/mut` (about five minutes). Each mutant's result is written to `results.jsonl` in `--out` the moment it is done, so a run stopped part way loses nothing: run the same command again and it carries on (`--fresh` starts over), or `node scripts/mutate.mjs --out /tmp/mut --merge /tmp/mut` writes the report of what finished, marked partial. `--shard 3/8` runs every eighth mutant from the third, `--merge a b c` makes one report of several folders, `--lines 1860-1880` runs part of the file, `--list` prints the mutants, and `--ids` and `--recheck` run chosen mutants or an earlier report's survivors against other test files (`--tests @list.txt`). The test files are the list `TESTS` at the top of the script; `docs/status/mutation-testing.md` says why those.

The report (`report.md`): the score (caught out of all), a line saying it is partial if a shard or a stopped run left mutants out, the score by kind of change, then every survivor grouped by function, with its line, the original text and the mutated text, in the same order every run, so two reports compare with `diff`.

Read a survivor as a question: could a teacher see this change? If yes, the rule needs a test, and since that is a grade-math test it goes to Colin (CLAUDE.md rule 2): list it for him, do not write it. If no (the change is equivalent, such as `>=` against a value that never lands on the boundary), leave it. A killed mutant whose only killer is a test that reads `calc.js`'s text is weaker than it looks.

## More than one pull request

GitHub's merge queue is not available here (the repository belongs to a personal account), so the order is kept by hand. Whoever starts the builders keeps one ordered list of open pull requests, in lanes. Ask them for your place before you open a pull request.

- **Lanes.** The live database is one lane: one migration pull request at a time, applied and merged before the next is applied. Pull requests that edit the same file are one lane: the later one is not pushed until the earlier has merged. Everything else runs side by side.
- **A push is expected to be green.** Before the first push, run on the Mac the whole unit suite, both type checks, Prettier, the size and audit tests, your browser spec, and every browser spec that loads a file you changed (not the browser specs when `same-program.mjs --prove` passes: "A pull request the proof passes on skips the browser run on the Mac"). Never use GitHub to find out.
- **Never push to a pull request whose run is still going.** Each push cancels that run and costs 15 minutes. If a run has failed, read every failing job's log, reproduce each failure on the Mac at that commit, fix them all, prove them, then push once.
- **A migration pull request is a draft until its migration is applied.** It carries the schema snapshot as it will be after the migration, so one re-run of `checks` after the apply turns it green with no new commit. Apply it only when it is next to merge and green but for `checks`. Then re-run `checks` alone (`gh run rerun <run> --job <id>`, or `--failed`) and merge it. No other pull request merges in those minutes. A pull request that touches no database file does not run the snapshot step, so an apply does not turn it red.
- **When `origin/main` has moved in files you touch,** merge it in once, right before your final run, not after every merge.
- **When main's run is red, the line stops.** Nothing else merges. Whoever keeps the list turns auto-merge off on the queued pull requests (`gh pr merge N --disable-auto`) and back on when main is green. The fix goes to the front.
- **Two fix pull requests that each fail on the other's fault** are combined into one.

## A red check

Do these in order. Do not touch the code until step 3.

1. Read the failing job's log (`gh run view <id> --log-failed`) before anything else. Read every failing job, not the first.
2. Reproduce it on the Mac at that commit.
3. Sort it into one of four kinds:
   - **This change broke it.** Fix the code, and add a test.
   - **The test is wrong.** Fix the test, and say why in the commit.
   - **It fails on `origin/main` too.** Stop. Tell whoever keeps the list. Change nothing: the line stops and one fix goes to the front.
   - **It cannot be reproduced and passes on one re-run.** Re-run once, no more. Then add `@flaky` to its title (`playwright.config.js` leaves those out of the gating run, and the `e2e-flaky` job runs them without blocking) and open an issue labelled `flaky-test` with the log and what you tried. The issue must record the attempt to find the cause. A unit test set aside the same way uses `it.skipIf(!process.env.FV_FLAKY)` with `@flaky` in its title; `FV_FLAKY=1 npx vitest run` runs it. Fixing it is its own pull request.
4. Never: re-run until green, raise a timeout to pass, weaken or delete an assertion, or tag a test `@flaky` before looking for the cause.

A test that fails twice under load is a lead before it is noise. Run it alone, then trace what the app did: more than one "flake" has turned out to be a real bug (a menu closed by a late redraw; the phone grader naming a passed student; a test server without Range support; an old clock).

## Reading the results

- A CI run can say "success" while its `e2e (n)` jobs were skipped (a duplicate run for the same commit, or a pull request that changed only docs). To find `main`'s last green commit, read the e2e jobs' own conclusions (`gh run view <id> --json jobs`), not the run's.
- Auto-merge can turn itself off after the checks pass. Confirm `gh pr view N --json state` says `MERGED`; if not, merge it by hand.
- A green pull request whose checks ran before `main` moved can still be broken by what merged since. Update the branch (`gh pr update-branch`) and let the checks run again.
- `e2e/work-wall.spec.js` fails on a Mac on a clean `main` and passes on GitHub; don't chase it locally. Layout-heavy specs need more time on GitHub's slower runners.

## Live checks

Two runs look at the real thing, never at a pull request, and neither gates a merge. Both use the one shared live test account (`TEST_USER_*`, `e2e-real/README.md`), so **only one runs at a time**: they share the concurrency group `live-student`, and before you start `e2e-real` or `e2e-live` on a Mac, run `pgrep -fl "playwright.*real\|playwright.*live"` and wait if anything answers. Do not start one at 10:00 UTC.

| What                                                              | When                                      | Looks at                                                                                                                                                                                         | Red means                                                                                  |
| ----------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `live-site.yml` (`e2e-live/`)                                     | after a push to `production`, and by hand | fullvision.ca itself: the sign-in page's policy, a teacher signing in, a mark saving and surviving a reload with its audit row, the phone app, the student card screen against the live function | the release is broken for teachers or students; issue labelled `live-site-failing`         |
| `live-student.yml` (`e2e-real/student/`, `e2e-real/persistence/`) | nightly at 10:00 UTC, and by hand         | main's code against the live database: the student page handing in work, then every teacher save                                                                                                 | the live function or database refuses what main's code sends; issue `live-student-failing` |

After a push, `live-site.yml` first waits (up to 10 minutes) for fullvision.ca to serve that commit: the build names the service worker's cache after Netlify's `COMMIT_REF`, so `/sw.js` carries the commit's first 12 characters. "The release did not appear" means the deploy failed or is late: look at Netlify. A red run after a release is the first thing to read before anything else; open the run's report (screenshots only, 14 days: the repository is public, so there is no trace in CI). Run the site check by hand from a Mac with `npx playwright test --config=playwright.live.config.js` (`LIVE_URL` points it at another deploy). Both workflows report through `scripts/live-report.mjs`.

## A pull request with a migration

Rehearse it locally first (`docs/migrations.md`) and push it once, with the live schema snapshot. The order for applying it is in "More than one pull request".

## Hooks

`.claude/settings.json` runs `scripts/hooks/guard.mjs` before every shell command and every Supabase migration, SQL or edge-function call a Claude session makes. It holds the limits a session must never cross by accident:

- **Production:** opening, pushing or merging anything into `production` is refused unless Colin's latest message says "release" (CLAUDE.md rule 8).
- **The live database:** every `apply_migration` and `deploy_edge_function` on `gradebook-prod`, and any `execute_sql` there that is not plainly a read, asks him first (CLAUDE.md rule 1). Plain `select` counts go through.
- **Skipped checks:** `--no-verify`, and a force-push to `main` or `production`, are refused.
- **Deleted tests:** a commit that deletes a test file needs a line starting `Tests removed:` saying why.

If the guard itself fails it lets the call through, so a bug in it never stops work. Its cases are in `tests/hooks-guard.test.js`; change both together.

### Type checking as you go

Colin, Nov 29 2026: "For everything we do from now on, there must be type checking … Type checking as we go." The type check CI runs (`npm run typecheck`, then `npm run typecheck:ratchet`) also runs at two earlier moments, through `scripts/hooks/typecheck.mjs`:

- **After every edit** a Claude session makes to a file the check reads (app code under `shared/`, `teacher/`, `teacher-mobile/` and `s/`, `types/*.d.ts`, `tsconfig.json`), as a PostToolUse hook in `.claude/settings.json`. Errors go back to the session as the edit's result; fix them before moving on.
- **Before every commit** that stages such a file, whoever or whatever makes it, through `.githooks/pre-commit`. A failing check stops the commit. `npm install` turns it on (`prepare` sets `core.hooksPath`); run `git config core.hooksPath .githooks` in a checkout made before then.

The whole check takes under a second (TypeScript 7), so it costs nothing to run this often. It covers every app file, since each one starts with `// @ts-check`.

Like the guard, a failure inside the script itself lets the edit or commit through. Its cases are in `tests/hooks-typecheck.test.js`.
