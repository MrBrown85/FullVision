# Two Tabs on One Class: Design

Status: a design for review, Dec 17 2026. Nothing here is built, and it changes no code and no SQL. It replaces the fix in `docs/plans/stale-tab-plan.md` (PR 1263, closed Nov 13 as unsound), which stays as the record of the fault. Under the Dec 15 rule, a data-layer change gets a written design and an independent review before a builder starts.

No grade math changes. Nothing is deleted on the server. A tab may now keep another tab's change where today it throws it away. Because that changes which marks a saved copy holds, Colin reviews it (CLAUDE.md rule 2).

## 1. What still happens (checked Dec 17)

On `main` at `2a820bbe5`, closed PR 1263's harness and a direct probe were run in the unit suite, with two tabs simulated over one saved copy and one outbox. All three faults in `stale-tab-plan.md` still happen, signed in and in Demo Mode:

- **F1.** Tab A fills a column. Tab B, which has not caught up, types one mark. The guard blocks B's save ("student-count dropped from 10 to 2"), and B's mark is not saved on the device.
- **F2.** Tab A adds a piece of work and 30 marks. Tab B renames another piece. A's new work and its 30 marks are gone from the saved copy. Signed in, no delete reaches the server, so a reload from the server brings them back. In Demo Mode they are gone.
- **F3.** Tab B saves a status. The status tab A saved a moment before is gone from the saved copy. Signed in, the server keeps it; in Demo Mode it is lost.

The live app is worse than the probe. With `classCopiesIdb` on (since release #2773), each tab holds its own copy of a class's 14 cached parts in memory (`shared/class-copies-idb.js`, `states`), and a write puts the whole part into IndexedDB with no check (`putQueued`). Whichever tab writes a part last wins it. Tab B never sees tab A's text there until it reloads.

A tab learns that another tab saved through `td-data-sync` (`_initCrossTab`, `shared/data.js`). It then reloads the class from the server, but only once it has been quiet for 2 seconds and the outbox is empty (`_waitForQuietCourse`). Offline, that never happens. In Demo Mode there is no server to reload from.

## 2. Why this can work now when PR 1263 could not

PR 1263 caught a tab up before each save, at each call site in `shared/data.js`. Two reviews found writers that skipped the catch-up: the Note for the Report, the Return Grades switch, a re-key, and a tab on an older build. Any one of them could still write a stale copy.

Since then, every saved-copy read and write goes through one doorway: `ClassCopies` (`shared/class-copies.js`). `tests/storage-kinds.test.js` fails on any other file that reaches a copy's key. So the catch-up moves into the doorway, and no writer can skip it. The three call-site writers named above all reach the copy through `_saveCopy` or `ClassCopies.set`. An older build is the one writer the doorway cannot change (section 9).

## 3. The rule: a write puts back only this tab's change

For each part of each class, the doorway keeps three texts in mind:

- **base**: the text this tab's memory matches, set when the tab reads the part into memory or finishes writing it.
- **mine**: the text this tab is writing now.
- **stored**: what the shared store holds at the moment of the write.

If `stored` equals `base`, nobody else wrote the part, and `mine` is written as today. That is nearly every write.

Otherwise another tab wrote it. The doorway works out this tab's change, `diff(base, mine)`, and applies only that change to `stored`. Then it writes the result, makes the result the new `base`, and hands it back to the data layer (section 5). The change is worked out from two texts of this tab's own, so it can never contain another tab's data. This is `stale-tab-plan.md`'s option B, moved down into the doorway.

`base` generalises what the app already keeps for scores and statuses (`_keptText`, `_keepText`, `shared/data.js`; `docs/plans/one-mark-save-design.md`, step 4). The builder moves that into the doorway for every part in section 4, and `_keptText` becomes a reader of it.

## 4. What counts as one record, part by part

A merge needs to know what one record is. A part's shape decides it. The shapes below are the ones the backup file's types record (`types/backup-shapes.d.ts`, `BackupClass`), which mirror the saved copies:

| Shape                                           | Parts                                                                                               | One record                                                                      |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A class's scores, by student                    | `scores`                                                                                            | one cell: student, piece, tag (`_scoreEntryKey`, `shared/data-report-notes.js`) |
| A list of rows with ids                         | `students`, `categories`, `assessments`, `rubrics`, `modules`                                       | one row, by `id`                                                                |
| An object keyed by one id                       | `statuses`, `rubric-checks`, `flags`, `notes`                                                       | one key                                                                         |
| An object keyed by student, then by a second id | `goals`, `reflections`, `overrides`, `term-ratings`                                                 | one student and second key                                                      |
| A list of plain values                          | `custom-tags`                                                                                       | one value: added or removed                                                     |
| Settings                                        | `courseconfig`                                                                                      | one setting, as `class_settings_newer_wins` (M16) settles them on the server    |
| One whole value                                 | `report-config`, `learningmap`, `bundle-meta`, `assign-cal-noschool`, `quiz-written`, teacher parts | the whole part: last write wins, as today                                       |

The rest (`rubric-prints`, `quick-obs`, `withdrawn`, `student-profile-summaries`, `grade-returns`, `dibels`, `goal-dates`, `core-self`) are not in the backup file. The builder reads each one's shape from the code in the first slice and gives it a row. That slice puts the table in `shared/storage-kinds.js` beside each part, and a test fails for any `COPIES` part with no merge rule, so a new part cannot be added without one. A part whose shape differs from this table is raised with Colin before it is built.

## 5. When both tabs changed the same record

- **Both changed one record:** this tab's change wins. It is the teacher's newest action, and the server already keeps the last write it receives. Within a row, only the fields this tab changed are put back. A level and its + or − are one field.
- **The other tab deleted a record that this tab changed:** the delete wins and the record stays gone. A mark typed onto work another tab deleted is not kept. The same goes for a student another tab withdrew: their marks move to the Withdrawn copy as the withdrawal left them.
- **This tab deleted a record the other tab changed:** this tab's delete wins.
- **Order of a list** (categories, units): this tab's order wins only if this tab changed the order. A row the other tab added keeps its place after the row it followed.

## 6. Memory and the server baseline after a merge

When a write had to merge, the doorway hands the result back through one callback, `onMerged(part, cid, result, theirs)`. Here `theirs` is `diff(base, stored)`, the other tab's change. The data layer then:

1. Puts `result` into this tab's memory (`_cache`), in place, so objects other code holds stay the same objects.
2. Applies `theirs` to this tab's server baseline (`_serverState`), so the next save sends only this tab's own changes. The other tab already sent its own through the shared outbox. Without this step, a merged row the other tab created would look like a new row here and be sent twice.
3. Bumps the grade data version (`bumpGradeData`) for a grade part, and redraws once, through the existing `_invalidateAndRerender`. The redraw waits for 2 seconds with no edit here, the quiet `_waitForQuietCourse` uses, so it never redraws under a teacher's typing. It does not wait for the outbox to empty, as that function does, so it also redraws offline. Memory already holds the merged result, so a save made before the redraw is right.

The server reload in `_runCourseRefresh` stays as it is. It still brings changes from other devices.

## 7. The guard

Today the scores guard compares what a save would write with the saved copy (`shared/data-shape-upgrades.js`, "BLOCKED scores save"). That is what blocks B's single mark in F1: B's whole old copy looks like a mass delete against A's fill.

The guard moves to this tab's own change. It blocks when `diff(base, mine)` would remove most of this tab's marks, the same thresholds as today (over 50% of students, over 70% of entries). An empty or half-built memory still trips it, which is what the guard is for. A tab that is merely behind no longer does.

## 8. IndexedDB: compare and set

With the cache on, `stored` is in IndexedDB, and a tab's memory of it can be old. A write cannot be merged against stale `stored`, so the cache's write becomes a compare and set, as the outbox already does (`shared/outbox-idb-store.js`):

1. `ClassCache.set` keeps the tab's `base` with the queued text.
2. The flush opens one `readwrite` transaction per class. For each queued part it reads the stored text. If that equals `base`, it writes `mine`. If not, it merges (section 3) inside the same transaction and writes the result. The merge is plain JavaScript and runs inside the transaction's success handler, so no other tab can write in between.
3. The check is the text itself, not a counter. A counter would have to be raised by every writer, an older build included, and a missed one would hide a change (`stale-tab-plan.md`, "How a tab knows it is behind"). Comparing texts needs no new field and no change to the database, so no class has to download again.
4. After the commit, the tab posts `{ cid, part, text }` on a new channel, `fv-class-copies`. Every other tab replaces its memory of that part's stored text with the message's. Its memory of the class (`_cache`) is not touched until it writes, or until its own refresh runs.
5. Merged results reach the data layer through `onMerged` after the commit. Until then the tab shows its own text, which already holds its own change.

A failed transaction drops the class's cache, as today (`drop`), and the class downloads at its next opening.

## 9. Where the store is localStorage

Demo Mode, classes with a local id, and any page with the cache off keep their parts in localStorage. There the read, the merge and the write all run in one go, synchronously, in `ClassCopies.set`, and `onMerged` is called before `set` returns. `stored` is read fresh with every write, as `inLocalStorage.get` already does.

## 10. Re-keys

A local id that becomes a server id changes the text of every part that names it. If `base` kept the old id, `diff(base, mine)` would read the change as one row deleted and another added. So `_rekeyField` re-keys `base` as it already re-keys `_keptText` (`shared/data.js`, `_rekeyField`). A re-key that arrives from another tab (`_applyRemoteRekey`) does the same, and does not write the part. Its first write afterwards merges, if it has to.

## 11. A tab on an older build

An older build's tab writes whole parts with no merge, and the doorway cannot change it. Two things limit the harm:

- A tab on this build never loses its own change to an older tab. Its next write sees `stored` differ from `base` and merges.
- An older tab that writes after a newer tab can still drop the newer tab's change from the saved copy. Signed in, the server keeps it, and the next class load brings it back. The old-app check (`shared/app-old.js`, released in #2784) reloads an older tab in the background and shows the FullVision Was Updated card in one that is in use.

The one place a change can still be lost is Demo Mode in a browser that has both an old and a new tab open. This is accepted and named here.

## 12. Not covered

- A screen that is out of date. It still redraws only after a merge or at the existing refresh.
- Two devices. They meet only on the server, and the newer-wins rules (M9 to M18) settle them there.
- A part written by code outside the data layer that keeps its own copy in memory, if one is found. The builder lists any it finds in its first slice.

## 13. Slices

Each slice is one pull request, with the checks in `docs/testing.md`.

1. **Merge rules, no change in behaviour.** The table in section 4 in code, beside each `COPIES` part, with a pure `mergeCopy(part, base, mine, stored)` and its unit tests. These include round trips: merging with `stored === base` gives `mine` exactly. The test that every part has a rule.
2. **localStorage: merge at the doorway.** `base` kept by `ClassCopies`, `onMerged` wired in `shared/data.js`, the baseline step (section 6) and the guard on this tab's change (section 7). Demo Mode and cache-off pages get the fix here. PR 1263's tests (`tests/stale-tab-catches-up.test.js`, `e2e/stale-tab-catches-up.spec.js`), adapted to today's harness, pass. **Colin's review.**
3. **IndexedDB: compare and set.** Section 8, behind a build switch (`copiesMerge`), on in a later pull request after one release. **Colin's review.**
4. **Re-keys and the old helpers.** Section 10, and `_keptText` read from the doorway.

## 14. Proofs every slice carries

- F1, F2 and F3, each signed in and in Demo Mode. Both tabs' changes are in the saved copy. Each tab's write reaches the server once, and nothing is deleted on the server.
- Three tabs, where the tab behind keeps both other tabs' changes and its own.
- Both tabs offline, then online: each tab's writes go once.
- A mark typed on work another tab deleted is not kept, and does not come back after a reload.
- The guard still blocks an empty memory and a half-built one (PR 1263's four guard tests).
- A 30 × 60 class: a write that has to merge takes under 20 ms on the slowed-CPU runner. A write that does not merge is within 5% of today.

## 15. What Colin decides

1. **Same record changed in both tabs:** this tab's change wins (recommended), or the record is kept as the other tab left it.
2. **Demo Mode with an old and a new tab:** accept the loss named in section 11 (recommended), or add a check that refuses an older tab's write in Demo Mode.

## 16. Risks

- **A wrong `base`** would count another tab's change as this tab's own. `base` is set only from text the doorway itself read or wrote; an unknown `base` falls back to today's behaviour, never to a guess.
- **A merge rule that is wrong for a part** could join two records that should stay apart. Slice 1's round-trip tests, and the per-part review of section 4's table, are the check.
- **Cost on large classes.** A merge parses three texts. It runs only when another tab wrote the part since this tab last did.
