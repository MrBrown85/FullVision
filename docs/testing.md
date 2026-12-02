# Testing a change

What to run before a pull request opens, and how to read the results. The merge and release rules themselves are CLAUDE.md rule 8; this file is the how. Every item here is here because skipping it once turned `main` red or failed a pull request.

## What gates a merge

A pull request merges only when both required checks pass: `test-and-format` (vitest, the innerHTML audit, the database drift check, Prettier) and `browser-tests` (Playwright). The browser tests run again on `main` after each merge, which catches two pull requests that pass alone and fail together.

The browser tests run on twelve machines (the most that fit GitHub's 20 jobs at once on the free plan, with the unit shards (when GitHub runs them), `checks`, `db-rules` and `e2e-flaky` running beside them). `scripts/e2e-shard.mjs` deals the test locations out by their measured time from `scripts/e2e-shard-times.json`, so the shards finish together; refresh that file by hand now and then: `gh run view <green main run id> --log > log.txt`, then `node scripts/e2e-shard.mjs --refresh log.txt > scripts/e2e-shard-times.json`. A pull request that changes only `docs/`, top-level `.md` files, `migrations/local-test/` or `.claude/` skips the browser shards; `browser-tests` still passes. `main` always runs them all.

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

### A new file must be registered

- A new JavaScript file starts with `// @ts-check`. That is all the type check needs: `tsconfig.json` reads the folders, not a list of files, and `scripts/typecheck-ratchet.json` lists only the files not yet checked (a list that only shrinks).
- A file a page loads by a tag is precached by the build (`scripts/sw-precache.mjs`), so it needs no line in `sw.js`. Only a file no page names by a tag (one loaded on demand, a picture, a font) is written into `sw.js`'s list; `tests/sw-precache.test.js` fails if one is missing, or if `sw.js` repeats a page's file.
- A new script tag also goes in `tests/setup.js` when the unit tests load it, and in `docs/ARCHITECTURE.md`'s list in `teacher/app.html`'s order, as a bullet, not a number, so nothing after it is renumbered (`tests/docs-sync.test.js` checks it). For the phone: `teacher-mobile/index.html` and `tests/setup-mobile.js`. For the student page: the list of scripts in `tests/student-card.test.js`.
- A new `Grader` action is listed in `tests/grader.test.js`, `tests/grade-return-data.test.js` and `scripts/differential/writers.mjs`.
- File and function size limits (`tests/file-size.test.js`, `tests/function-size.test.js`; DECISIONS "Size limits for new code") only shrink. A file at its limit means the new code goes in a new file. Each source file's limits are in its own small file, `tests/size-baseline/<its path>.json`; `npm run size -- --update` lowers them. Raising a number is a visible edit to that file with a reason in the pull request.
- A module's globals for the type check go in `types/globals/<its path>.d.ts` (`teacher/grader-view.js` → `types/globals/teacher/grader-view.d.ts`), never in `types/globals.d.ts` (`tests/globals-split.test.js`).
- Two pull requests that each add a file still both touch the page that loads it (`teacher/app.html`, in load order) and, when tested, `tests/setup.js`. Those lists stay by hand because their order is the load order.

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

### The student page

Check student-page work in WebKit (Safari's engine) as well as Chromium, 320 to 430 px wide: the `webkit-student` project in `playwright.config.js`, on with `FV_WEBKIT=1`. GitHub installs only Chromium. WebKit is not iOS Safari: a real iPhone is the only proof of address-bar, safe-area and text-size behaviour.

### Unit-test traps

- linkedom has no capture phase, so a menu opened inside a click handler is closed by its own click-away. Open it with `contextmenu` in a unit test and test the click in Playwright.
- A CSS `var()` does not work in an SVG `stroke` attribute; use `style`.

## Where the checks run

The four unit shards run on the owner's Mac (a GitHub self-hosted runner, two at a time), so they stop using GitHub's limit of 20 jobs at once. Everything else stays on GitHub's Linux machines: `checks`, `db-rules` (it needs a PostgreSQL service container), `test-and-format`, every browser job and `changes`. Linux is what caught real faults, and the Mac's file system ignores the case of file names, so `checks` also runs `scripts/check-file-case.mjs` to catch a name in the wrong case.

The job `where` chooses the machine on each run. The Mac's heartbeat (`scripts/mac-runner-heartbeat.sh`, every minute while it is awake) saves the time in the repository variable `FV_MAC_SEEN`. The shards go to the Mac only when that is under 150 seconds old and the pull request is not from a fork; otherwise they run on GitHub. The shards also go to GitHub when two or more jobs are already queued or running on the Mac (counted from the runs and jobs the API lists), because the Mac has two slots and a third shard would wait behind them while GitHub's machines are free; if that count cannot be read, they go to GitHub too. A sleeping Mac therefore costs a pull request at most about two and a half minutes before it falls back, and never blocks a merge. A fork's pull request runs everything on GitHub. The run's summary says which machine was chosen and why.

Is the runner online: `gh api repos/MrBrown85/FullVision/actions/runners --jq '.runners[] | {name, status, busy}'`.

## More than one pull request

GitHub's merge queue is not available here (the repository belongs to a personal account), so the order is kept by hand. Whoever starts the builders keeps one ordered list of open pull requests, in lanes. Ask them for your place before you open a pull request.

- **Lanes.** The live database is one lane: one migration pull request at a time, applied and merged before the next is applied. Pull requests that edit the same file are one lane: the later one is not pushed until the earlier has merged. Everything else runs side by side.
- **A push is expected to be green.** Before the first push, run on the Mac the whole unit suite, both type checks, Prettier, the size and audit tests, your browser spec, and every browser spec that loads a file you changed. Never use GitHub to find out.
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

- **After every edit** a Claude session makes to a file the check reads (app code under `shared/`, `teacher/`, `teacher-mobile/` and `s/`, `types/*.d.ts`, `tsconfig.json`, the ratchet list), as a PostToolUse hook in `.claude/settings.json`. Errors go back to the session as the edit's result; fix them before moving on.
- **Before every commit** that stages such a file, whoever or whatever makes it, through `.githooks/pre-commit`. A failing check stops the commit. `npm install` turns it on (`prepare` sets `core.hooksPath`); run `git config core.hooksPath .githooks` in a checkout made before then.

The whole check takes under a second (TypeScript 7), so it costs nothing to run this often. It covers every file that starts with `// @ts-check`: a file still on `notYetChecked` is not type-checked, so an error made in one is not caught until the file moves over.

Like the guard, a failure inside the script itself lets the edit or commit through. Its cases are in `tests/hooks-typecheck.test.js`.
