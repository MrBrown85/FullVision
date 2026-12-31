# Removing the Old Code

What is left of the old data layer, the old way files share names, and the files that are too big. The old computer app went on December 30 2026.

Since December 29 2026 no live screen reads or saves a class through the old data layer (`docs/ARCHITECTURE.md`, "The old data layer"). It stays for the Mac app, for sending what a device held from before the move, for sign-in and Demo Mode's switches, and for some rules the door still calls. The old tables stay until after July 2027.

## 1. The Old Data Layer

**The end:** one way to read and save, not two. `shared/data*.ts`, `shared/offline-queue.ts` and the switches `FV_SITE`, `FV_LAYER` and `FV_DATA` are gone, and every grade is the same. The door still loads much of the old layer, so callers move over in batches first, on their own, since this touches saving.

These go with it. None is worth doing to the old layer alone, except where a date is given:

- **The outbox** (`shared/outbox-*.ts`; `docs/decisions/topics/data-and-saving.md`). From January 12 2027 the import of the old localStorage value can go (`shared/outbox-old.ts`). While the outbox stays: an entry is sent only once the store says this tab's claim on it was applied, and anything that reads the outbox at start-up waits for `v2Queue.ready()`.
- **The saved class copies** (`shared/class-copies*.ts`; `docs/decisions/topics/data-and-saving.md`). The copy is a cache: one that is wrong, missing or unreadable is thrown away and the class downloaded again. The localStorage backend for its 14 parts goes after the send-ups do, with one sweep of the old keys.
- **The send-ups of data only a device held:** `sendUp`, `noSendUp`, `_courseRowNeverUpdated`, `_sendUpCurriculumTags`, the `fv-sent-up:` notes, the `has` notes in `shared/storage-kinds.ts` with `PLAIN_CLASS_COPIES`, the items set aside as `gb-core-self-held-` and `gb-goal-dates-held-`, the term rating send (`shared/term-ratings-load-send.ts`), the report layout kept when the server's is empty, and the first sends in `shared/student-records-sync.ts`. Two things first: 30 days since the last of them was released, and a daily count of what devices still hold (`shared/device-only-held.ts`) at zero for 30 days. **The count is not right yet:** A3 still counts saved Incomplete Evidence choices, F counts Undo Last Marking until that moves, and a student withdrawn before reaching the server is not counted.
- **The old class load:** `get_gradebook`'s path in `shared/data-class-loading.ts`, with `_classBundleEnabled` and `_cacheFirstEnabled`.
- **What the old app left saved on each device,** names included, once nothing is waiting there.

**Never** send `Clear-Site-Data: "storage"`: it would wipe unsent saves.

## 2. Teacher Data Kept Only on a Device

Colin, December 15 2026: "move all of it". Everything a teacher makes goes to the server. Only queues of unsent work, locks and marks with no teacher content, view settings and Demo Mode stay on the device.

**Not built: Undo Last Marking.** What the last Mark Row and the last Mark Blank Cells Missing or Excused changed is in localStorage (`gb_filled …`, `data-api/fill.ts`), so another device can't undo it. Undo puts back only a cell still showing what the marking set. The rule for the design: one record per student or piece, and the later marking wins. **Colin's review:** Missing and Excused change grades, so an Undo from a second device changes them. The table first drawn for it was for the old tables, and is in git history (`docs/status/device-only-to-server.md`).

## 3. Names Shared on `window`

Every file is an ES module and each page has one entry. What is left is taking the bridges off, in batches cut from fresh `main`, one batch open at a time (`npm run debt` counts what remains):

- A caller imports what it uses. Then the `window.X` line comes off, with its declaration in `types/globals/` and the `typeof` checks for it.
- `configure()` handovers become imports, and copied helpers become the shared one.
- Tests move to real imports, and `load()` lines in `tests/setup.js` fall toward none.
- Last, Vite's `output.strictExecutionOrder` can come off.

**While a bridge stands:**

1. A module keeps its old global name until nothing reads it as a global. A name another file changes is a getter and setter on `window`, then an exported `setX()`.
2. Its declaration in `types/globals/` points at the real type.
3. `tests/setup.js` loads modules whose bridges set the same globals. `appSource(file)` hands a test a module's text with the imports and exports taken out, which is safe only while every import is also a global.

**Stays classic:** the vendor libraries, `curriculum_data.js`, the workers and what they load, and the scripts before the first paint (`shared/sentry-init.js`, `shared/motion-safety.js`, `shared/device.js`).

**A page's entry** is generated, never edited by hand (`scripts/modules/entry.mjs`). It can be run again on fresh `main`, so a conflict is solved by running it. Never split an entry with a second `import()` for "the rest": that runs after `DOMContentLoaded` and `load`, and files that listen for those never hear them.

A batch changes import lines, bridge lines and declarations, never a body. When a real type replaces `any`, the strict-error count may rise if the pull request names this as the cause.

## 4. Cutting the Big Files

Every app file is type-checked, and strict mode is at 0 errors. `shared/data.ts` is cut into the `shared/data-*.ts` files. A section leaves a file when it is loosely tied: 150 lines or more, sharing 12 or fewer names with the rest (measured December 2 2026; measure again first).

| File                            | Lines that leave | Sections                                                                 |
| ------------------------------- | ---------------: | ------------------------------------------------------------------------ |
| `shared/comment-bank-engine.ts` |            1,894 | Competencies as Skills, The Class's Lines, Generate, the top of the file |
| `s/app.ts`                      |              745 | Demo Mode's three answers                                                |
| `shared/report-blocks.ts`       |              650 | Curricular Competencies table, Proficiency                               |
| `s/send.ts`                     |              309 | Demo Mode's sample, Unsend and Replace                                   |

`s/page-view.ts` (153) has one loose section, which leaves when someone next works in the file. `shared/calc.ts` is in no live build; it goes with the old data layer.

**The rules for a cut:**

1. A type-check pull request changes no running code, and a tool proves it: `scripts/split/same-program.mjs --prove origin/main`.
2. A cut is its own pull request, made and proved by script: `scripts/split/cut-module.mjs --prove origin/main` (how to run it is at the top of the script). Start the title with `Split:`, or CI doesn't run the proof. Nothing is retyped. A declaration gains `export` if another file needs it, and that is all.
3. The order parts move in is the order they load in. A new file imports only from files that moved before it, never from the file it left. `node scripts/split/load-order.mjs` and `tests/load-order.test.js` hold it.
4. Names with a getter and setter are never imported. They are read and set by their bare name.
5. Bridge lines, type declarations and size limits move with their names, and every import of a moved name points at the new file.
6. Listeners run in the order they were added, so one added as a file loads stays where it is.
7. No `@ts-ignore`, `@ts-expect-error` or `@ts-nocheck`, and no cast to `any` to make an error go away.
8. A piece cut from a closure file gets the main file's functions through `configure(h)`, and the checker no longer catches a wrong call across the cut.

## Also Open

- `claude/missing-counts-as` (built November 30, no pull request, its migration not applied) changes files that have been typed and renamed since. Merging it means keeping their types.
- Flaky, seen once on GitHub: `e2e/audio-engine.spec.js:273`.
