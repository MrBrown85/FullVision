# Plan: the app's files become TypeScript (`.ts`)

The last step of item 2 in `docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md`: modules (done), Vite (done), strict errors to 0 (done, #2785), then rename to `.ts`. Colin, Dec 16 2026: "release then start the .ts rename".

## Where it stands (Dec 17 2026)

Step 0 merged as #2786. Steps 1 to 3 went as one pull request, not five batches: no other work was open on the app files, and one change is one proof. 728 files became `.ts`. Three things the plan did not foresee:

- **Names held as text.** The router's on-demand lists and the student page's grade files name files in strings. The converter moves them (`to-ts/post-names.cjs`) and the proof fails on one left behind.
- **The builds that serve source files.** The files the build carries for tabs from before the Vite switch, and the old build, are served as `.js` with their types stripped (`scripts/source-as-js.mjs`), until slice 6 of `docs/plans/vite-plan.md` removes both.
- **A duplicate function** JavaScript allowed and TypeScript does not (#2788).

Next, and not in this plan: the `any` types.

## What changes and what does not

- About 730 app files in `shared/`, `teacher/`, `teacher-mobile/` and `s/` become `.ts`. Their JSDoc type labels become TypeScript's own syntax: `/** @param {string} x */ function f(x)` becomes `function f(x: string)`, and `/** @type {T} */ (v)` becomes `(v as T)`.
- **What the app runs does not change.** A proof (below) strips the types from each new `.ts` file and checks that what is left is the old `.js` file's code, comments aside.
- **About 15 files stay `.js`.** These are the ones the browser loads by address, unbuilt:
  - the workers and what they load
  - the three scripts that run before the first paint (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`)
  - the comment and proficiency banks and the sample class, which are data, not code (`shared/bank-*.js`, `shared/comment-bank.js`, `shared/seed-data.js`)

  These stay checked through JSDoc, as today.

- `types/*.d.ts` stay. A shape only one file uses can move into that file later.

## Pilot (Dec 16, on the strict branch)

`teacher/cm-guardians.js`, 1,333 lines, converted in 6 seconds by TypeScript 5.9's own fixes:

- "annotate with type from JSDoc" moved 81 labels.
- "convert typedef to type" converted 23 typedefs.
- A small script turned 43 casts into `as`.

4 errors were left, all from three gaps in TypeScript's fixes that the script will cover:

- a generic `@template`
- an optional `[param]` marker lost on a one-line label
- a cast nested inside another cast

TypeScript 7 (the checker the project uses) has no fix API yet. The converter uses TypeScript 5.9 as a dev-only tool; the check stays on 7.

## Steps

**0. Make the rename possible, with no file renamed yet (one PR).**

- `npm run dev` moves from `serve` on the source to Vite's dev server on the same port (8347). A browser cannot run `.ts` itself, so this reverses one line of `docs/plans/vite-plan.md` ("npm run dev stays serve on the source"). `npm run dev:local` gets the same env injection as a Vite plugin. Demo Mode must work there as before.
- A helper that finds an app file by name whether it ends in `.js` or `.ts`. The 341 tests that read source text and the 18 scripts that look for `.js` move to it, so every one of them survives the rename unchanged after this.
- `tsconfig.json` includes `**/*.ts` as well. ESLint and Prettier take `.ts`.
- The browser tests run on the build, so they do not change.

**1. The converter and its proof (same PR as the first batch).**

- `scripts/types/to-ts.mjs <files>`: renames each file, runs the fixes above, handles the three gaps, rewrites import paths only where a test or tool needs it (Vite resolves `./x.js` to `./x.ts` inside TypeScript), and runs Prettier.
- `scripts/types/prove-ts.mjs --base <ref>`: for each renamed file, strips the types (`ts.transpileModule`), parses the result and the old `.js` from `<ref>`, and fails unless the two are the same program, comments ignored. This also catches a cast or label that changed code. The same rule holds as for labels: no new `any`, no `@ts-ignore`/`@ts-expect-error`/`@ts-nocheck`.
- CI runs the proof on a PR whose title starts "TypeScript:".

**2. Rename in batches, sources first.**

- The batches use the import-depth layers from the strict job, in about 5 PRs of about 150 files each. Each PR runs the converter and fixes what is left by hand. These are labels only, so the proof gates them.
- A batch merges only when `npm run typecheck` and the proof both pass.
- Each batch PR lowers the size limits with `node scripts/size-limits.mjs --update`, so the one-time raise from #2785 comes back down.

**3. Close.**

- Docs: `CLAUDE.md` (stack and where things live), `docs/ARCHITECTURE.md`, `docs/testing.md`.
- The pre-commit hook and the type-check ratchet cover `.ts`.
- After that, `{any}` labels (7,058 on Dec 16) are `any` in TypeScript syntax. Replacing them is the next job and is not in this plan.

## Risks

- **Dev server change.** Vite's dev server serves the same source as modules but rewrites import paths. The load-order and early-list code (`shared/entry-guard.js`, `data-fv-early`, the router's modulepreload hints) must behave the same. The Step 0 PR checks Demo Mode on all five pages.
- **Paths named by text.** Dynamic `import('../shared/bank-sets.js')` and the service worker's precache list name `.js` paths. Vite rewrites imports in the build. `scripts/sw-precache.mjs` reads the build's manifest, so the build is unaffected. Its source-mode list is checked in Step 0.
- **Tests that read code text.** A test that matches a JSDoc cast by text (like `tests/report-note.test.js`) needs its pattern widened once, in the batch that converts that file.

## Time

- Step 0: one evening.
- Steps 1–3: two evenings, mostly agent time.
