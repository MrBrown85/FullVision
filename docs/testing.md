# Testing a change

What to run before a pull request opens, and how to read the results. Merge and release rules: CLAUDE.md rule 8.

**The workflow (Colin, 2026-12-22):** quick checks before a merge, thorough ones after. On the Mac, run only the tests for what you changed. GitHub runs everything else: the checks below on the pull request, then Safari and the long simulator tests on main after the merge. A whole suite run on the Mac repeats what the checks do and slows every other agent.

## What gates a merge

Three required checks: `test-and-format` (vitest, the innerHTML audit, the database drift check, Prettier), `browser-tests` (Playwright against the Vite build) and `iphone-app` (the iPhone apps' quick check when a pull request touches them or what they pack: the students' app, and the teachers' app's tests with one screen test and its engine's; it passes on its own otherwise. The teachers' other screen tests run on main after the merge. The Mac app is on ice, and nothing checks it: `docs/decisions/2026-12-29-mac-app-on-ice.md`). `browser-tests` is Chrome on a pull request, the new web app on the live data layer alone (below); the student page in Safari's engine (`e2e-webkit`) runs on main after the merge, and its text-size sweep nightly.

On a pull request each browser test runs once: the new web app's on the data layer fullvision.ca runs on, on 5 machines (`e2e-live`), and all the rest, with those that wait for that layer, on 4 (`e2e`). After a merge both run whole, on 8 each. `tests/e2e-every-test-runs.test.js` fails if a test would run on none, and a machine fails when a test skips itself and `e2e/skipped.js` doesn't say why. Two pull requests' runs fit in the account's 40 jobs at once; a third waits. Tests made in a loop on one line share a shard, so a long loop gets one `test(...)` line per part. Refresh shard timings weekly: `gh run view <green main run id> --log | grep '^e2e (' > log.txt`, then `node scripts/e2e-shard.mjs --refresh log.txt > scripts/e2e-shard-times.json`.

A pull request that changes only `docs/`, top-level `.md` files, `migrations/local-test/` or `.claude/`, or that the same-program proof passes on, skips the browser shards.

## Before a pull request opens

Run each once. Tests: only the ones for your change, never a whole suite.

```bash
npx vitest run <the test files for your change>
npm run typecheck           # full tsc
npm run typecheck:ratchet   # can pass while full tsc fails
npm run check:edge          # edge functions: deno check and deno lint
npm run check:new           # the rebuild's code rules (docs/new-code.md)
npx playwright test e2e/<the spec for your change>.spec.js
```

- A run that names only specs of the new web app doesn't build today's (`scripts/new-app-only.mjs`). Write options with `=` (`--workers=2`); with `-g`, a folder or no name, both are built.
- `FV_LAYER=new npx playwright test` runs the new web app's specs on the data layer fullvision.ca runs on. **Run a new or changed spec of the new web app this way before you push**: a pull request runs it only here (`e2e-live` in `ci.yml`, part of `browser-tests`), and the layer it replaced runs it after the merge, so try both. `FV_NOT_LIVE=1` is the other half: what a pull request runs on the old layer. They plant a class in `localStorage` and read it back there, as the old app kept it: `e2e/translate/` carries it both ways, and fails a test whose class it can't carry whole ("translator: can't carry …"). `e2e/waiting.js` names the ones left out, with why; `FV_LAYER=new FV_WAITING=1` runs only those. That list only gets shorter (`scripts/waiting-shrinks.mjs`); the nightly run says which of them passed, as a notice. Where the two layers rightly differ, a spec asks `ON_LIVE_LAYER` (`e2e/new-app.js`).
- To run test files on GitHub instead of the Mac: push, then `node scripts/proof.mjs unit|browser <files>`. Its exit code is the result, and `--red <commit> --fails "<title>"` also runs a commit without the fix, where each test named must fail (`.github/workflows/proof.yml`). On GitHub the run itself ends green even when tests fail, so a red meant to be red never shows as a failed check on `main` or a pull request. Never for a branch that must stay private.
- Fix a type error with a true type, never `any`, `@ts-ignore` or a cast that hides a real null.
- A browser spec that lands on the teacher app, then moves pages, reloads or runs code there, first calls `await appBooted(page)` (`e2e/app-booted.js`; `gotoApp` does).
- CI fails a pull request that raises any count in `npm run debt` over main's. New code exports a name and its readers import it; nothing new goes on `window`. If a count must rise, say why in the pull request and ask Colin.

### A pull request the proof passes on skips the browser run on the Mac

For a `Type check:` pull request, commit, then run `node scripts/split/same-program.mjs --prove origin/main`. If it passes, skip the browser specs and say so in the pull request; GitHub skips the shards too. A change to the proof's own scripts, `package.json`, `package-lock.json` or `.github/` is never proved.

### Other proofs

- **A batch of files becoming modules** (`scripts/modules/convert.mjs --prove` passes): on the Mac run only the browser specs for what the files serve, plus `loading-on-demand` and `smoke`; WebKit only for a student-page file. A batch the speed check finds slower on every page is split, and the slow part waits as a draft.
- **"TypeScript:"** title (renaming files to `.ts`): run `node scripts/types/prove-ts.mjs`.
- **"Comments only"** title: run `node scripts/prove-comments-only.mjs origin/main`.

### A new file must be registered

- New code builds HTML with `` html`…` `` and `setHtml`, never `esc()` and `innerHTML` (`docs/screens.md`). A file moved over comes off the baseline with `node scripts/html-template-guard.mjs --update`.
- A new app file is `.ts`, imported by its full name (`./x.ts`). A file that must stay `.js` starts with `// @ts-check`.
- A new file is an import line in its page's entry, in run order (`docs/ARCHITECTURE.md`, whose shared list follows the desktop's run order). One among the first files, up to `shared/supabase.ts`, also goes in `entry-early.js` (`node scripts/modules/entry.mjs <the page>`). Only the browser specs catch a file that needs another's promise as it loads: the unit tests wait between files.
- On a merge conflict in a page or its entry, take theirs whole, run `node scripts/modules/entry.mjs <the page>`, and put back your branch's imports.
- Only a file no page loads by tag or import (on demand, a picture, a font) goes in `sw.js`'s list; the build precaches the rest.
- A new `Grader` action is listed in `tests/grader.test.js`, `tests/grade-return-data.test.js` and `scripts/differential/writers.mjs`.
- Only `layer/grades/` works out a grade (`tests/one-grade-place.test.js`). After taking an old one away: `node scripts/one-grade-place/place.mjs --update`.
- Size limits and page download budgets (`tests/bundle-budget/`) only shrink; at a limit, new code goes in a new file. `npm run size -- --update` and `node scripts/bundle-budget.mjs --update` lower them. Raising one is a hand edit with a reason in the pull request.

### Where a new entry goes

One file per entry, so two pull requests never edit the same lines (`docs/decisions/2026-12-01-conflict-proof-shared-files.md`). No entry goes in `docs/STATUS.md`, `DECISIONS.md` or `migrations/local-test/README.md`:

- A decision: `docs/decisions/YYYY-MM-DD-short-name.md`.
- A feature with work left: `docs/status/short-name.md`, updated in the same pull request as the change.
- A migration's local rehearsal: `migrations/local-test/sections/YYYY-MM-DD-short-name.md`.
- A module's globals: `types/globals/<its path>.d.ts`, not `types/globals.d.ts`.
- A file's size limits: `tests/size-baseline/<its path>.json`.
- What the new app's pages share (the Mac's lists, routes, icons): `docs/new-code.md`, "Lists Every Page Adds To".
- A spec that runs in WebKit: `e2e/webkit/<student, teacher or phone>/<spec-name>.txt` holding the spec's name.

### Layout and fit tests run in a wide font too

GitHub's and teachers' fonts are wider than a Mac's. Run each fit or size assertion twice: in the page's font, and with this forced on:

```js
'*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
```

When the wide run fails, fix the layout, never the assertion, and show it fails on the old code. A fixed-width box checks that its text fits. iPad widths include 744, 820 and 1024.

### Dates

- Date added work from `Date.now()`, never a fixed day.
- If a test sets a clock, seed Demo Mode's class after.
- Take "today" as the code under test does, never as `new Date().toISOString()`'s UTC day.
- Run new tests once with `TZ=UTC`.

### Timing

A timing test (motion, drags, typing, frame reads) also runs with the CPU slowed four to six times (CDP `Emulation.setCPUThrottlingRate`). Prove a timing fix with `--repeat-each=20 --workers=5` under the slowdown. A slowdown that changes what a teacher sees is an app bug. Phone specs wait for `settled()` (`e2e/phone-jump.js`) before reading the current card.

### Speed for loading changes

`perf-ab.yml` times a change to how pages load (imports, script tags, the build, the preload or precache list) on its pull request, base against branch on one runner. It fails, without gating, when the branch is over 10% slower on every page or never draws a page the base draws. Read its comment before merging; a page over 5% slower is worth a look. Never compare two separate `perf.yml` runs: runners differ more than such a change does.

### The computer app's speed

`e2e-perf/new-app.spec.js` times the Gradebook, the Grader and Assignments on a class with about 640 pieces of student work in, after each merge (`perf.yml`, the `computer-app` job), and is red when a step is over its limit. To set the limits again after a change that is meant to be slower, run Speed by hand with 10 rounds and set each well above the slowest of them.

### The build

Specs run against `dist/`, the Vite build Netlify publishes.

- A spec waits on what the screen shows, never on a source file's address or a script tag. Use `builtFile(...)` for a file loaded on demand and `entryFile(page)` for a page's entry (`scripts/e2e-build.mjs`).
- A change to a build script, `sw.js` or `shared/auto-update.ts` runs `e2e/sw-upgrade.spec.js` in Chromium and WebKit.

### The door's Swift

It is not in git, so **before a bare `swift build` or `swift test`, run `node scripts/door-swift.mjs`.** `ios/test-mac.sh`, `ios/test.sh`, Xcode, and a checkout, merge or pull do it for you. A merge you finish by hand and your own edit to the door do not.

### The student page

GitHub runs it in WebKit on main after each merge; a red run there is fixed next. Run WebKit by hand only to debug, or before a pull request that changes how the student page is laid out or loads: `FV_WEBKIT=1 npx playwright test --project=webkit-student <spec>`.

- A test wrong only on Linux WebKit handles that in its setup and says why. A page bug in WebKit gets an issue labelled `webkit-student`; skip the test in WebKit only, naming the issue.
- Only a real iPhone proves address-bar, safe-area and text-size behaviour.
- The `e2e/student-*.spec.js` specs use a fake `student-submit`. A change to `s/`, `supabase/functions/student-submit/` or a migration the student page reads also runs the student specs in `e2e-saves/` before its pull request opens (`npm run test:saves:new`): they use the real function on a throwaway database.

### Unit-test traps

- Unit tests run on the live data layer: an import of `data-api/x.ts` gives `door/x.ts`, and so does a `vi.mock` of it (`scripts/old-layer-tests.mjs`). Those in `tests/on-the-old-layer.json` still run on the old one. That list only gets shorter: `node scripts/old-layer-tests.mjs --try <the test files>` takes off each that passes.
- linkedom has no capture phase, so a menu opened in a click handler is closed by its own click. Open it with `contextmenu` in a unit test; test the click in Playwright.
- A CSS `var()` does not work in an SVG `stroke` attribute; use `style`.

### Mutation testing

`scripts/mutate.mjs` plants one small bug at a time in `shared/calc.ts` and runs the grade-math tests; a mutant none fails on is a survivor. It never gates; the full run is on GitHub. Prove a change to the script on a sample: `node scripts/mutate.mjs --limit 100 --workers 3 --out /tmp/mut`.

Could a teacher see a survivor's change? If yes, the missing test is grade math: list it for Colin (CLAUDE.md rule 2), do not write it. If no, leave it.

### Proving a test can fail

`scripts/prove.mjs` breaks one line of the app on purpose, sees that your test catches it, puts the line back, and keeps a record in `proofs/` for a reviewer to read. The test must pass first, then fail on an assertion: a crash, a syntax error or a timeout is not a proof.

```bash
npm run prove -- tests/a.test.js --name "the test's title" --file shared/x.ts --find 'a < b' --replace 'a <= b' --why "what a teacher would see"
npm run prove -- --check               # which proofs still stand, and which have changed since; it never fails a build
npm run prove -- --replay --stale      # plant the faults again where something changed (without --stale, all of them)
```

- You choose the fault: break the line the test's title names. A browser spec works the same way, and so does a save test (`e2e-saves/`), with nothing more to set. Commit the app file first, and the `proofs/` file with your test.
- A run that was killed outright leaves the fault in the file: `node scripts/prove.mjs --restore`.
- A Swift test goes through `--run '<command>' --assertion '<pattern>'`, where the pattern is what only a failed assertion prints. It is recorded as that weaker kind (`"runner": "generic"`). Not tried on a Swift test yet.
- A browser proof that failed because something was not on the page is kept with `"failedOn": "missing element"`, and `--check` lists it apart as "proved, read by a person": a fault that stops the whole page from drawing fails the same way, so read the failure.

## Landing trains

Far fewer pull requests, and code is read before it is tested (Colin, 2026-12-23). A branch does not open its own pull request. Each division keeps one train branch at a time: finished branches merge into it, it opens one pull request, gets one full check and lands, and the next train starts from main. There is no merge queue. Whoever starts the builders keeps the order of trains.

- **Read before run.** Write, then run only what takes seconds: the type checks, lint, `check:new` and the unit file for what changed. A reviewer who did not write it reads the diff. Only then does it take a browser run, a Mac compile or a simulator turn. Each behaviour still gets its red-then-green proof.
- **Joining.** A branch joins by a merge once it has been read and its own tests pass. Whoever joins second settles the conflict, inside the train. Generated files are remade once, at the end.
- **Leaving.** A train leaves with what is ready, at about 5,000 changed lines or when nothing else is within the hour. It never waits for a straggler. Its driver opens the pull request, sets auto-merge and confirms it.
- **A failed check.** The failing test names the branch. Revert that branch's merge in the train (`git revert -m 1 --no-edit <merge>`) and run again. A revert finished by hand after a conflict removes that branch's tests, so its message needs a `Tests removed:` line naming the branch. Git then counts the branch as merged, so before it joins a later train, merge main into it, revert the revert there, and see that `git diff origin/main...HEAD` shows all of it.
- **Alone, never in a train:** a change to `shared/offline-queue.ts`, class loading, the data-layer map or the re-key paths; grade math; a migration; a `Type check:` change, a gather or a cut (the same-program proof covers the whole diff). Code that is wrong without a database change stays off main until that change is live.
- **Size.** Never split work to make it easier to read. One reviewer reads about 3,000 changed lines in a pass; a bigger train gets one reader per folder and one for the seams between them.
- **A push is expected to be green.** Before the first push, run the tests for your change, both type checks, Prettier and your browser spec (none when the same-program proof passes). The checks run the rest.
- **Never push to a pull request whose run is still going.** After a failed run, fix every failing job, then push once.
- **A migration pull request** is rehearsed locally first (`docs/migrations.md`), pushed once with the schema snapshot as it will be, and stays a draft until applied. One at a time: apply it only when it is next to merge and green but for `checks`, re-run `checks` alone (`gh run rerun <run> --job <id>`), and merge. Nothing else merges in between.
- **When `origin/main` has moved in files you touch,** merge it in once, right before your final run.
- **When main's run is red, nothing else merges.** Whoever keeps the order turns auto-merge off on open pull requests (`gh pr merge N --disable-auto`) until main is green. The fix goes first.
- **Two fix pull requests that each fail on the other's fault** become one.

## A red check

Do not touch the code until step 3.

1. Read every failing job's log (`gh run view <id> --log-failed`).
2. Reproduce it on the Mac at that commit.
3. Sort it:
   - **This change broke it.** Fix the code and add a test.
   - **The test is wrong.** Say so and stop. Someone who wrote neither the test nor the change fixes it, says why in the commit, and sees it fail again on the fault it guards.
   - **It fails on `origin/main` too.** Stop and tell whoever keeps the list. Change nothing.
   - **It cannot be reproduced and passes on one re-run.** Add `@flaky` to its title (unit tests: `it.skipIf(!process.env.FV_FLAKY)`) and open a `flaky-test` issue with the log and your search for the cause. The fix is its own branch.
4. Never re-run until green, raise a timeout, weaken or delete an assertion, or tag `@flaky` before looking for the cause.

A test that fails twice under load is a lead: run it alone and trace what the app did.

## Reading the results

- A run can say "success" with its `e2e (n)` jobs skipped: judge `main`'s last green commit by its jobs (`gh run view <id> --json jobs`).
- Auto-merge can turn itself off. Confirm `gh pr view N --json state` says `MERGED`; if not, merge by hand.
- A green pull request can be broken by what merged since: `gh pr update-branch` and rerun.
- `e2e/work-wall.spec.js` fails only on a Mac; don't chase it.

## Live checks

`live-site.yml` checks fullvision.ca after each push to `production` and nightly at 10:30 UTC. It never gates; a failure opens or updates one GitHub issue (`scripts/live-report.mjs`). Read a red `live-site` run before anything else after a release.

`load-nightly.yml` runs the load test on a small made-up copy, never the live database, nightly at 09:00 UTC; it opens an issue if a class opens or a mark saves too slowly (`docs/database-rebuild.md`, "The load test").

`real-saves.yml` runs the web app's saves against a real database that is never the live one, after a merge to main, nightly at 11:00 UTC and by hand (`e2e-saves/README.md`). Its two halves run side by side and each has its own issue: `live-app` (`npm run test:saves:new`) is the app fullvision.ca serves, and `old-app` (`npm run test:saves`) the one it replaced. Before a release, read `live-app`; a green `old-app` says nothing about it.

It uses one live test account (`e2e-live/README.md`), so one runs at a time: before a run on the Mac, wait until `pgrep -fl "playwright.*live"` answers nothing. Never start one at 10:30 UTC.

## Hooks

`scripts/hooks/guard.mjs` checks a Claude session's shell and Supabase calls. It refuses `production` unless Colin's latest message says "release", asks him before any write to `gradebook-prod`, and refuses to skip or turn off the git hooks or to force-push to `main` or `production`.

`.githooks/` runs on every commit, whoever or whatever makes it: `pre-commit` formats what is staged and then runs the check below, and `commit-msg` stops a commit that deletes a test, in either app or the Swift ones, without a line that starts `Tests removed:`. `post-checkout` and `post-merge` make the door's Swift again. `npm install` turns them on; in an old checkout, `git config core.hooksPath .githooks`.

`scripts/hooks/typecheck.mjs` checks code as it is written: after each edit a Claude session makes, after each shell command that leaves a checked file changed, and before each commit that stages one. Today's app gets the type check, the rebuild's code gets its own rules (`npm run check:new`, all but unused code), and the apps' Swift gets `bash ios/lint.sh` once that has been run in any worktree. Fix its errors before moving on.

All of them let the work through if the script itself fails: CI checks it again. Change each with its test.

## The Mac as a runner

The repository variable `MAC_RUNNER` chooses where the Swift jobs in `.github/workflows/ios.yml` run, by a runner's label. It is not set, so all of them run on GitHub's Macs and none starts on Colin's while they work (Colin, Dec 26 2026).

No job builds or tests the Mac app, and nobody runs `bash ios/test-mac.sh` while it is on ice (`docs/decisions/2026-12-29-mac-app-on-ice.md`). `bash ios/test-mac.sh TeacherKit` is not the Mac app: it runs the tests of the engine the teachers' iPhone app is built on, and `teachers-app` runs it on every pull request that reaches that app.

There are five runners on Colin's Mac, `colins-mac` to `colins-mac-5`, with nothing sent to them now. They are in `~/actions-runner` and `~/actions-runner-2` to `-5`, each with its own simulator (`FV_SIMULATOR` in its `.env`). `./svc.sh status` in a folder says whether it is up.

The second Mac does no FullVision work any more (Colin, Dec 25 2026). A job waits up to a day for a Mac that is off.

The repository is public, so **Settings › Actions › Require approval for all external contributors stays on**. A fork's pull request goes to GitHub's Macs, but a fork can rewrite the workflow: the setting is the lock.
