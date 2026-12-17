# Lists Pull Requests Add To Are One File per Entry (2026-12-01)

Superseded by `2026-12-17-finished-docs-leave-the-repo.md` (point 1: releases are on GitHub only, and `docs/STATUS.md` links the features with work left).

Colin, Dec 1: every doc or list that makes two pull requests conflict is split so they can't. Each conflict costs a full CI run of 13 checks, about 15 minutes. The decision log was the first (this folder, #2074), then the type-check and precache lists (#2076).

## What was measured

Over the last 80 merged pull requests the most-edited shared files were `tsconfig.json`, `sw.js` and the ratchet list (30 each, already derived by #2076), `docs/DECISIONS.md` (27, split by #2074), `tests/file-size-baseline.json` (26), `types/globals.d.ts` (26), `teacher/app.html` (24), `docs/STATUS.md` (21), `tests/setup.js` (21), `docs/ARCHITECTURE.md` (19) and `tests/function-size-baseline.json` (19). `docs/ROADMAP.md` was edited by one.

The conflicts actually resolved on branches since Nov 20 were in the two size baselines (12 merges), `docs/DECISIONS.md` (6), the lists #2076 derived, and the report fixtures. On Nov 30 two more were resolved by rebasing: `docs/STATUS.md` (two pull requests each adding a feature line) and `migrations/local-test/README.md` (two each appending a section). In `docs/ARCHITECTURE.md` the largest edits were the boot list renumbered (48 lines changed to add one) and the one-line paragraphs for the Dashboard, the phone's Grade tab and the student page, which every feature on them edited.

## What was decided

1. **`docs/STATUS.md`** keeps only what is stable and points at two folders. What a feature is and where it stands is one file per feature in `docs/status/`; a release is one file per release in `docs/releases/`, named `YYYY-MM-DD-N.md` by its day and pull request, and the newest is the last release. The lines were moved unchanged, the release line split one release a file.
2. **`migrations/local-test/README.md`** keeps the harness's introduction. Each migration's rehearsal is its own file in `migrations/local-test/sections/`, named by the day of the run; the 47 sections were moved unchanged.
3. **The size baselines** are one small file per source file, `tests/size-baseline/<its path>.json`, holding that file's line limit and its long functions. Same numbers; two limits in two source files never touch the same lines. The checks still fail on a grown file or function.
4. **`types/globals.d.ts`** keeps only what no one file owns (the server-call types, the Supabase client's shape, `__ENV` and the curriculum index). What a file sets is declared in `types/globals/<its path>.d.ts`, moved unchanged; `tsconfig.json` reads `types/**/*.d.ts`. The type check reads the same program and finds no errors.
5. **`docs/ARCHITECTURE.md`'s boot list** is bullets, not numbers, so a script added in the middle adds one line. Its long paragraphs have a line break after each clause (after "; " and between sentences), which renders the same, so two pull requests changing two clauses of one paragraph no longer edit the same line.
6. `tests/docs-sync.test.js` and `tests/globals-split.test.js` fail if an entry is added back to a retired list. `docs/testing.md`, "Where a new entry goes", and the builder and reviewer agents say where each one goes.

## What it does not change

- **`teacher/app.html` and `tests/setup.js` stay by hand.** Their order is the load order, and `tests/setup.js` loads a chosen subset with stand-ins between files, so it cannot be read from the page without changing what the unit tests run. Two pull requests that add a file in the same place still conflict there, and nowhere else.
- **`docs/ROADMAP.md` stays one file.** One of 80 pull requests edited it; its items are numbered, cited by number (`ROADMAP 1.7`), and amended in place. Split into files, two new items would both take the next number with no conflict to show it.
- **`docs/ARCHITECTURE.md` stays one document.** Its edits change existing paragraphs rather than add entries, so a folder would not stop them; the line breaks do. Two pull requests that edit the same clause still conflict, as they should.
- Nothing in the app, the database or a grade changes.
