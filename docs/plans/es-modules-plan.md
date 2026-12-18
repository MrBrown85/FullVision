# Move to the Browser's Own Modules: Plan

Stop sharing code through global names and tag order: each file imports what it uses and exports what it offers. Written Dec 9 2026 and approved by Colin. The full plan, the pilot's numbers and the record of each slice are in git history. Whether to add a bundler was decided separately (`docs/decisions/2026-12-10-no-bundler-rule-removed.md`, then `docs/decisions/2026-12-11-vite.md`).

## Where It Stands

**Slices 0 to 10 are built and released** (released in #2715 and #2743): one queue for every tag, tools that read modules, the converter (`scripts/modules/convert.mjs`), `shared/`, the grade math, the data layer, the phone, the student page, the desktop with on-demand `import()` loaders, and one entry module per page (slice 10: the phone #2721, the student page #2722, the early files #2729, the desktop with the sign-in and health pages #2731). The files are now `.ts` (`docs/plans/ts-rename-plan.md`).

**Slice 11, bridges off, is under way.** The unbridge tool (`scripts/modules/unbridge.mjs`) and every bridge that nothing read are off (#2744, #2782, #2783, released). On Dec 16 `npm run debt` counted 2,874 names a module still puts on `window` and 1,381 `typeof` checks for a name from another file.

## The Bridge (Still Holding Until Slice 11 Ends)

1. **A module keeps its old global name** (`window.X = X`) until nothing reads it as a global. A name another file changes is a getter and setter on `window` during the bridge, then an exported `setX()`.
2. **The type check follows the bridge.** A bridged module's declaration file in `types/globals/` points at the real type; it is deleted with the bridge.
3. **The tests follow the bridge.** `tests/setup.js` loads modules whose bridges set the same globals; `appSource(file)` hands a module's text to a test with its `import` lines and `export` words taken out. That is safe only while every import is also a global. A test moves to real imports when its file's bridge comes off.

**Stays classic:** the vendor libraries, `curriculum_data.js`, `sw.js`, the workers and the files they load, and the three scripts before the first paint (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`).

## Slice 11: What Is Left

In batches as callers finish, one lane, each batch cut from fresh `main`:

- Callers import what they use; then the `window.X` lines come off.
- The declaration files in `types/globals/` for those names go.
- The `typeof` checks for a name the file now imports go (a lint error in a module).
- The `configure()` handovers become imports.
- Copied helpers are replaced by the shared one.
- Tests move to real imports; `load()` lines in `tests/setup.js` fall toward none.
- After the bridges are off, Vite's `output.strictExecutionOrder` can come off (`docs/plans/vite-plan.md`).

## Guards

- **New files start as modules.** `scripts/debt-counts.mjs` counts classic app files and bridged names; each count may only fall.
- **Load order is checked.** A unit test fails on a module tag before a classic tag it reads at load time, and on an import cycle that does work at load time.

## Slice 10, As It Runs (Built)

`docs/ARCHITECTURE.md` cites this for how each page's entry is made.

- **Entries are generated, never edited by hand.** `scripts/modules/entry.mjs` turns a page's module tags into one entry module that imports the same files in the same order, and rewrites the page to load it. It can be re-run on a fresh `main`, so a conflict on a page is solved by running it again. It refuses what it cannot prove safe (a classic file between modules that reads an app name as it loads, an import cycle that does work as it loads, a tag it does not recognise). `--prove` checks the order.
- **The guard.** `shared/entry-guard.js`, a classic tag before the entry, shows Could Not Open with Try Again when a file fails, throws or does not arrive. On the student page it speaks in a student's words (`data-fv-words="student"`).
- **Early files.** A page named in `scripts/modules/entry-page.mjs` `EARLY` gets an early list (`entry-early.mjs`): its first files, which the guard starts with `import()` the moment it runs, so the session and the outbox start before the last file arrives. The entry still imports every file, early ones first.
- **Never split an entry with a second `import()` for "the rest":** it runs after DOMContentLoaded, `load` and the first `pageshow`, and files that listen for those never hear them (tried and dropped).
- **Unit tests do not import a page's entry** (it starts the app); `tests/setup.js` reads the list from the entry.

## Risks

- **Offline.** A module that imports a file the worker did not save fails as a whole; `tests/sw-precache.test.js` fails if a reachable file is missing.
- **The test harness.** Moving tests to real imports is the largest hidden cost of slice 11.
- **Merge conflicts with feature work.** A batch changes import lines, bridge lines and declarations, never a body. One batch open at a time.
- **The type count.** When a real type replaces `any`, the strict-type-error count can rise; allowed when the pull request names this as the cause (Colin's decision 2).
