# Two Tabs on One Class: Design

Status: a design, revised six times on Dec 17 2026 after an independent review and five more passes; the sixth found it sound (section 17 says where each finding is answered). Nothing here is built, and it changes no code and no SQL. It replaces the fix in `docs/plans/stale-tab-plan.md` (PR 1263, closed Nov 13 as unsound), which stays as the record of the fault. Under the Dec 15 rule, a data-layer change gets a written design and an independent review before a builder starts; the reviewer found it sound on its sixth pass, so it waits only for Colin's answers in section 15.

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

Since then, every saved-copy write goes through one doorway: `_saveCopy` or `ClassCopies.set`, `trySet` and `commit` (`shared/class-copies.js`). `tests/storage-kinds.test.js` fails on any other file that reaches a copy's key. The review found no writer that goes around it, the three named above included. So the catch-up moves into the doorway, and no writer can skip it. Wipes (sign-out, `_removeLocalKeys`) still remove keys directly; they delete, and section 3's rule for a missing part covers them. An older build is the one writer the doorway cannot change (section 11).

## 3. The rule: a write puts back only this tab's change

For each part of each class, the doorway keeps, per tab:

- **base**: one text, `baseText`: the stored text this tab's memory came from or last wrote. The doorway never holds a value for it, because the data layer edits its memory in place (`upsertTermRating` changes `prev`; score entries are changed where they sit), and a held object would turn into memory at a later moment. When a merge needs base as a value, `baseValue`, it is worked out then from `baseText` through the pure read upgrades (below) and the known re-keys (section 10). A text is never changed in place, and a merge is rare, so this costs nothing on an ordinary save.
- **mine**: the value this tab is writing now.
- **stored**: what the shared store holds at the moment of the write.

**Who sets base.** Only the data layer, explicitly, through `ClassCopies.adopt(part, cid, storedText)`. It calls it right after it reads a part into memory (after `migrateStudent`, `_migrateRubricScoreKeys`, `_applyIdRekeysToScores` and every other read upgrade). A write sets base by itself when it succeeds (below). A plain `get`, a compare (`_persistLoadedField`), a count (`countStorage`) or a check (`_savedScoresAreMine`, `_scoresOfLiveRows`) never sets it. A part that has no base, such as one set before `ready()`, is written as today.

**A read moves base only when it reads what is stored.** With the IndexedDB cache, `get` answers from this tab's memory of the part (`s.parts`), which can be this tab's own queued text, or memory-only text during a download, while a flush is open, or when the class has no store. Adopting that would hide an earlier queued edit from the next `diff`. So `adopt` is refused, and base stays where it was, while the part has queued or memory-only text.

Writers that keep no memory of their own read the copy, change it and write it back: quick observations (`shared/data-observations.js`, `saveQuickObs` and its readers), No School (`shared/data-no-school.js`, `teacher/assign-calendar-keep.js`), Quiz Confirm's record (`shared/data-quiz-written.js`) and report issues (`teacher/report-issues.js`). Each calls `adopt` right after its read, so its write merges like any other. Slice 1 lists every such writer; a test fails for a read-then-write of a copy with no `adopt` between.

**The rule:**

- If `stored` equals `baseText`, nobody else wrote the part, and `mine` is written as today. That is nearly every write.
- If `stored` is missing or will not parse, `mine` is written whole, as today, and `onMerged` is not called. One rule covers every way a part goes missing: a wipe (sign-out, the 14-day purge, a teacher switch), storage-full eviction of a class the cache still backs (`_removePlainCopies`, `shared/saved-copy-cleanup.js`, leaves it openable), a part removed as its normal empty state (Reset Learning Map removes `learningmap`, `_forgetGradeReturns` removes `grade-returns`, No School removes its part when no day is left, the `units` rename removes `units`), and Demo Mode and local-id classes, which have no `bundle-meta` to tell these apart. Nothing is merged against a missing part, so nothing can read it as "everything deleted", and a part that will not parse is replaced rather than kept broken.
- Otherwise another tab wrote the part. The doorway reads `stored` through the read upgrades (below), works out this tab's change as `diff(baseValue, mine)`, and applies only that change to the upgraded `stored`. Then it writes the result.

**Read upgrades inside a merge.** Not every read upgrade can run there. `_migrateRubricScoreKeys` depends on this tab's memory of assessments and rubrics (`_rubricLegacyKeyIndex`) and sets `_scoresApart`; the `units` to `modules` rename writes and removes copies as it reads; and `shared/class-copies-idb.js` cannot import the data layer. So slice 1 lists every read upgrade and what it depends on, and gives each a pure form with no side effects, which the data layer hands to the doorway with the write. An upgrade that cannot have one, such as the `units` rename, runs once at the class's load, before any merge, never inside one.

Because `baseValue` is `baseText` put through the same upgrades the load used, it is in the same shape as `mine`, this tab's memory, so an upgrade done on read is never counted as this tab's edit. The change is worked out from two values of this tab's own, so it can never contain another tab's data. This is `stale-tab-plan.md`'s option B, moved down into the doorway.

**When base moves.** Only after a write succeeds, and only to the text written, the merged text when it merged. `ClassCache.set` already keeps the queued text, so an IndexedDB flush that completes in a later task adopts the text it wrote, not memory as it is by then. An edit typed between the flush and its completion is not in that text, so it is still this tab's change in the next `diff`. A write that fails (storage full, a refused transaction) leaves base where it was.

`base` generalises what the app already keeps for scores and statuses (`_keptText`, `_keepText`, `shared/data.js`; `docs/plans/one-mark-save-design.md`, step 4). In slice 2, `_keptText` becomes a reader of `baseText`. Today `_safeLSSet` keeps the text it was handed before any merge (`shared/data.js`, `_safeLSSet`); after slice 2 it keeps the merged one, so a save with no server baseline never sends the other tab's rows again.

## 4. What counts as one record, part by part

A merge needs to know what one record is. A part's shape in memory decides it. The table covers every part in `COPIES` (`shared/storage-kinds.js`). Where the backup file's types record the shape (`types/backup-shapes.d.ts`, `BackupClass`), they are cited; slice 1 confirms each shape from the memory the data layer holds, not from the types.

| Shape                                        | Parts                                                                                                                                                  | One record                                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| A class's scores, by student                 | `scores`                                                                                                                                               | one cell: student, piece, tag (`_scoreEntryKey`, `shared/data-report-notes.js`). An entry with no piece has no key: it is kept from `mine` as today. |
| A list of rows with ids                      | `students`, `categories`, `assessments`, `rubrics`, `modules`, `units` (the old name of modules), `withdrawn`, `report-issues`, `assessment-resources` | one row, by `id`                                                                                                                                     |
| An object keyed by one id                    | `statuses`, `rubric-checks`, `flags`, `notes`, `courses` (by class id), `removed-sections`, `competency-descriptors`                                   | one key                                                                                                                                              |
| An object keyed by student, then a second id | `goals`, `reflections`, `overrides`, `term-ratings`                                                                                                    | one student and second key                                                                                                                           |
| A list of plain values                       | `custom-tags`                                                                                                                                          | one value: added or removed                                                                                                                          |
| Settings                                     | `courseconfig`                                                                                                                                         | one setting, as `class_settings_newer_wins` (M16) settles them on the server                                                                         |
| One whole value                              | `report-config`, `learningmap`, `bundle-meta`, `assign-cal-noschool`, `quiz-written`, `obs-templates`, `comment-templates`                             | the whole part: last write wins, as today                                                                                                            |

Not yet placed, because the backup file does not record them: `rubric-prints`, `quick-obs`, `student-profile-summaries`, `grade-returns`, `dibels`, `goal-dates`, `core-self`. Slice 1 reads each from the code and gives it a row. The shapes this table guesses for `withdrawn`, `report-issues`, `assessment-resources`, `removed-sections` and `competency-descriptors` are confirmed the same way.

Slice 1 puts the table in `shared/storage-kinds.js` beside each part. A test fails for any `COPIES` part with no merge rule, so a new part cannot be added without one. A part whose shape differs from this table is raised with Colin before it is built.

## 5. When both tabs changed the same record

- **Both changed one record:** this tab's change wins. It is the teacher's newest action, and the server already keeps the last write it receives. Within a row, only the fields this tab changed are put back. A level and its + or − are one field.
- **The other tab deleted a record that this tab changed:** the delete wins and the record stays gone. A mark typed onto work another tab deleted is not kept. The same goes for a student another tab withdrew: their marks move to the Withdrawn copy as the withdrawal left them.
- **This tab deleted a record the other tab changed:** this tab's delete wins.
- **Order of a list** (students, assessments, categories, modules): this tab's order wins only if this tab changed the order. A row the other tab added keeps its place after the row it followed. Student and assessment order goes to the server as roster and list positions (`_studentRosterPositionChanged`), so the order the merge gives memory and the order it gives the server baseline must match, or positions are sent for rows that did not move.

## 6. Memory and the server baseline after a merge

When a write had to merge, the doorway hands back `theirs`, the other tab's change, worked out as `diff(baseValue, upgraded stored)`, through one callback, `onMerged(part, cid, theirs)`. In one task, before anything else can run, the data layer:

1. Applies `theirs` to this tab's memory (`_cache`), in place. It does not replace memory with the merged result: memory may already hold a later edit than the one written, and replacing it would drop that edit. In place also keeps every object other code holds the same object. The calls after a save use the very object passed in (`_rememberServerState`, `_cleanOrphanedScores`); a replaced list would make `_cleanOrphanedScores` remove the other tab's new work's marks.
2. Applies `theirs` to this tab's server baseline (`_serverState`), in the same order as memory, so the next save sends only this tab's own changes. The other tab already sent its own through the shared outbox. A write of the other tab's that is refused or dead-lettered is put back in that tab's own baseline, as today; this tab never had it to resend. Where a save has no server baseline, it falls back to a copy of the part it read before writing (saveScores' `before` and `groupBefore` in `shared/data-shape-upgrades.js`, saveAssignmentStatuses' `before` in `shared/data-scoring.js`, through `_serverStateOr`). That fallback becomes the base from before the write with `theirs` applied, which `onMerged` hands over beside `theirs`. It is neither the copy as read before the merge, which would send the other tab's rows again, nor base read back after the write, which already holds this tab's edit and would make the save send nothing and stop group grading from copying to linked members.
3. Moves `base` on by `theirs` too, and, in IndexedDB, re-bases any text this tab has queued and not yet flushed onto the result (section 8).
4. Bumps the grade data version (`bumpGradeData`) for a grade part, and asks for one redraw through the existing `_invalidateAndRerender`. The redraw waits for 2 seconds with no edit here, the quiet `_waitForQuietCourse` uses, so it never redraws under a teacher's typing. It does not wait for the outbox to empty, as that function does, so it also redraws offline. Memory already holds the merged change, so a save made before the redraw is right.

The server reload in `_runCourseRefresh` stays as it is. It still brings changes from other devices.

## 7. The guard

Today the scores guard compares what a save would write with the saved copy (`shared/data-shape-upgrades.js`, "BLOCKED scores save"). That is what blocks B's single mark in F1: B's whole old copy looks like a mass delete against A's fill.

The guard moves to this tab's own change. It blocks when `diff(baseValue, mine)` would remove most of this tab's marks (working out `baseValue` here costs one parse of `baseText`, in place of the parse of the saved copy the guard does today), the same thresholds as today (over 50% of students, over 70% of entries). An empty or half-built memory still trips it, which is what the guard is for. A tab that is merely behind no longer does. With no base, the guard works as today.

## 8. IndexedDB: compare and set

With the cache on, `stored` is in IndexedDB, and a tab's memory of it can be old. So the cache's writes become a compare and set, as the outbox's already are (`shared/outbox-idb-store.js`).

1. **A flush** (`flushClass`) opens one `readwrite` transaction per class. For each queued part it reads the stored text. If that equals `baseText`, it writes the queued text. If not, it merges (section 3) and writes the result. The merge is plain JavaScript and runs inside the read's success handler, so the transaction stays open and no other tab can write in between. The transaction commits after the last write, not before (`putQueued`'s `t.commit()` moves to the end).
2. **Edits during a flush.** A `ClassCache.set` that arrives while a merging flush is open queues its text as today. When the flush's `onMerged` runs (section 6), the queued text is re-based onto the result in the same task: `theirs` is applied to it. So the next flush sees `stored` equal to `baseText` only when its queued text already holds `theirs`.
3. **Pagehide.** `flushNow` writes at once because the browser may not run later callbacks, and a read, merge and write cannot be relied on there. With no broadcast, a tab cannot know at that moment whether another tab wrote. So `flushNow` writes no part. The class is already marked dirty, because `_markSavedCopyDirty` runs before an edit's first `set` (`shared/data-class-bundle.js`). A dirty class opens from its copy and is then checked against the server. `class-copies-indexeddb-plan.md` ("Dirty, and a tab closed early") already accepts that a tab closed before its last write reopens showing the older value until that check. Signed in, the change itself is in the outbox, which keeps its own notes through pagehide (`shared/outbox-notes.js`). The cache is only on when signed in, so Demo Mode never reaches this path.
4. **A download's commit.** `commit` puts all 14 parts and checks only the stamp's version (`ClassCache.commit`). A download whose fetch began before another tab's write would put back the older text. `beginDownload` runs only after the bundle has arrived (`_downloadIntoCache`, `shared/class-state.js`), and it can see only this tab's memory, so it is too late and in the wrong place to note what is stored. Instead `_doInitData`, which is async, reads the 14 stored texts in one readonly transaction just before it calls the bundle function and records them, and `commit` compares each part's stored text with what was recorded inside the commit's transaction. Reading what is stored, not this tab's base, matters: the download that follows another tab's write is usually set off by that write, which is already stored by the time this tab's refresh starts (the refresh waits for the shared outbox to empty), so a recorded base would mismatch every round and flushing would never start again while the other tab is active. Read fresh, the commit fails only if a write lands during the fetch itself. On a mismatch the commit is skipped: no part is written, and the cache is not dropped. The existing `NewerCopy` path is not used, because it calls `drop(cid, true)`, which sets `s.dropped` and turns every later `set` into memory only for the rest of the page. `commit` hands back its `store` before its transaction runs, so the class's `bundle-meta` still names a store after a skipped commit; `usable` then refuses the copy on its stamp, and the class downloads again at its next check. A commit that completes adopts all 14 parts' texts, because the writes made during a download are memory only (`ClassCache.set` while `s.downloading`) and no ordinary write would move base. A skipped commit makes the stored texts its transaction just read the new base, and the class then flushes nothing: the skip sets `s.stored = false`, as the cache already does for a class with unsent writes, without `drop` and without making the class unopenable. Two reasons. With base left from before the download, the next flush would count the download as this tab's own edit and write the server's older value over the other tab's newer one; with nothing flushing, no merge uses the new base. And the guard (section 7) then judges a typed mark against a recent copy, not one from before the download, so a download that removed most of the class's work cannot make the next typed mark look like a mass delete. The next download reads what is stored before its fetch, so its commit completes unless another write lands during that fetch, and flushing starts again (`s.stored = true` at the commit). The class's `bundle-meta` already makes the next opening download.
5. **No broadcast.** An earlier draft sent each written text to the other tabs. It is dropped: a tab's memory of a part (`s.parts`) is also its queued text, and replacing it would lose an unflushed edit. Each flush reads `stored` inside its own transaction, which is all the merge needs.

A failed transaction drops the class's cache, as today (`drop`), and the class downloads at its next opening. Base does not move (section 3).

## 9. Where the store is localStorage

Demo Mode, classes with a local id, and any page with the cache off keep their parts in localStorage. There the read, the merge and the write all run in one go, synchronously, in `ClassCopies.set`, and `onMerged` is called before `set` returns. `stored` is read fresh with every write, as `inLocalStorage.get` already does.

## 10. Re-keys

A local id that becomes a server id changes the text of every part that names it. A merge that diffed across a re-key would read it as one row deleted and another added, and section 5's "this tab's delete wins" would then drop the other tab's edit to that row. So the merge maps ids first: before any `diff`, it applies the re-keys this page knows to all three of `baseValue`, `mine` and the upgraded `stored`. A row is then the same row in all three.

The re-keys are in two maps: `_idRekeys` (students, work, categories and the rest) and `_learningMapIdRemap` (subjects, groups, sections and tags, `_rekey` in `shared/data.js`). Both are applied, by the same per-kind rules `_rekey` already uses to rewrite memory: a tag's new id changes `tagId` inside score entries, which is part of a score's record key, and `tagIds` on rubrics and work; a section's new id changes the section keys in goals, reflections and overrides. Slice 1 takes those rules out of `_rekey` into one pure function that both `_rekey` and the merge call.

Base is a text and is not re-keyed: when stored holds a server id and `baseText` the local one, the texts differ, the write merges, and the merge maps the id in all three values. `_keptText`, which reads `baseText` after slice 2, gets its value through the same mapping. A re-key message that arrives late, or one from an older build that sends none, still leaves an id this page does not know. That is the case section 5's delete rule covers, and it is listed in section 12.

## 11. A tab on an older build

An older build's tab writes whole parts with no merge, and the doorway cannot change it.

- A tab on this build never loses its own change to an older tab. Its next write sees `stored` differ from `baseText` and merges.
- An older tab that writes after a newer tab can still drop the newer tab's change from the saved copy. Signed in, the server keeps it, and the next class load brings it back.
- What retires an older tab is `shared/auto-update.js`, not the old-app check. It looks for a new version when the tab comes into view and every 30 minutes, and reloads at a safe moment: the tab hidden, or shown in the last few seconds with no click or typing, nothing waiting in the outbox, nothing being edited. An older tab can therefore keep writing for 30 minutes or more after a release, longer while the teacher keeps typing in it. The old-app check (`shared/app-old.js`) does not help: it acts only when a database function refuses the app's number, and that number rises only with a migration (`shared/app-level.js`). This change has none, and Demo Mode never calls the database.

The one place a change can still be lost is Demo Mode in a browser with an older tab and a newer tab both open, within that window. This is accepted and named here.

## 12. Not covered

- A screen that is out of date. It still redraws only after a merge or at the existing refresh.
- Two devices. They meet only on the server, and the newer-wins rules (M9 to M18) settle them there.
- A re-key this page never heard of (section 10): the other tab's edit to that row can be dropped from the saved copy. Signed in, the server keeps it.
- A part written by code outside the data layer that keeps its own copy in memory, if one is found. The builder lists any it finds in its first slice.

## 13. Slices

Each slice is one pull request, with the checks in `docs/testing.md`.

1. **Merge rules, no change in behaviour.** The table in section 4 in code, beside each `COPIES` part, every part's shape confirmed from memory. A pure `mergeCopy(part, baseText, mine, storedText, upgrades, rekeys)` with its unit tests, including, for each part, that base rebuilt from the text a save writes equals memory right after that save (a field with no value counts the same as a missing one, as JSON drops it), and round trips (`stored` equal to `baseText` gives `mine` exactly) and re-keys. The test that every part has a rule.
2. **localStorage: merge at the doorway.** `ClassCopies.adopt` called at every load and successful write, `onMerged` wired in `shared/data.js`, the baseline step (section 6), the guard on this tab's change (section 7), and `_keptText` reading `baseText`. Demo Mode and cache-off pages get the fix here. PR 1263's tests (`tests/stale-tab-catches-up.test.js`, `e2e/stale-tab-catches-up.spec.js`), adapted to today's harness, pass. **Colin's review.**
3. **IndexedDB: compare and set.** Section 8, behind a build switch (`copiesMerge`), turned on in a later pull request after one release. **Colin's review.**
4. **Re-keys from other tabs.** The merge's id mapping for re-keys heard from another tab (`_applyRemoteRekey`), and its tests.

## 14. Proofs every slice carries

- F1, F2 and F3, each signed in and in Demo Mode. Both tabs' changes are in the saved copy. Each tab's write reaches the server once, and nothing is deleted on the server.
- A student whose stored copy predates `designations`: tab A sets one, tab B renames another student, and A's designations stay.
- Another tab's 14-day purge or storage-full eviction removes a part: this tab's next write is written whole, nothing in this tab's memory or server baseline is emptied, and no `onMerged` runs. The same in Demo Mode after Reset Learning Map in the other tab.
- An edit made while a merging flush is open keeps both it and the other tab's change.
- A download that began before another tab's write does not commit over it.
- Pagehide writes no part, and the class reopens dirty and is checked against the server.
- An edit typed while an IndexedDB flush is still completing stays this tab's change: another tab's write before the next flush does not drop it.
- Reset Learning Map in one tab, then a learning-map edit in the other: the edit is written, not skipped.
- A download whose fetch spans another tab's write skips its commit, keeps the cache, and downloads again.
- A tag re-keyed in one tab while the other marks that tag: the mark stays one cell, not a delete and an add.
- A quick observation added in each tab, cache on: both stay.
- A save with no server baseline after a merge sends exactly this tab's change: not the other tab's rows, and not nothing. Group grading still copies a mark to linked members.
- Two quick-observation edits queued in one tab before a flush, with another tab's write in between: both edits stay.
- A completed download moves base to what it wrote. A skipped one moves base to what is stored and flushes nothing; the next download, set off by the other tab's write while that tab keeps editing, completes and flushing starts again.
- After a skipped commit, a mark typed in a class the download thinned is kept and sent, not blocked by the guard.
- A term rating edited in place after a save, with another tab's write before the next: the edit stays.
- A re-key in one tab while the other edits the same row keeps the edit.
- `_cleanOrphanedScores` after a merged assessments save keeps the other tab's new work's marks.
- Three tabs, where the tab behind keeps both other tabs' changes and its own.
- Both tabs offline, then online: each tab's writes go once.
- A mark typed on work another tab deleted is not kept, and does not come back after a reload.
- The guard still blocks an empty memory and a half-built one (PR 1263's four guard tests).
- A write that fails for storage full leaves base where it was, and the next write still carries the change.
- A 30 × 60 class: a write that has to merge takes under 20 ms on the slowed-CPU runner. A write that does not merge is within 5% of today.

## 15. What Colin decides

1. **Same record changed in both tabs:** this tab's change wins (recommended), or the record is kept as the other tab left it.
2. **Demo Mode with an old and a new tab:** accept the loss named in section 11 (recommended), or add a check that refuses an older tab's write in Demo Mode.

## 16. Risks

- **A wrong base** would count another tab's change as this tab's own. Base is a text, set only by `adopt` right after a load or by a successful write, never by a read for any other purpose and never while the part has queued text; a part with no base is written as today.
- **An upgrade on read that the merge does not repeat** would show as an edit. The merge reads `stored` through the load's own upgrade functions, and slice 1 has a test for each.
- **A merge rule that is wrong for a part** could join two records that should stay apart. Slice 1's round-trip tests, and the per-part review of section 4's table, are the check.
- **Cost on large classes.** A merge parses three values. It runs only when another tab wrote the part since this tab last did.

## 17. The independent review (Dec 17), and where each finding is answered

Verdict: fix first. The merge in the doorway held up, and the review found no writer that goes around the doorway.

1. Base set by reads that never reach memory, and upgrades on read counted as edits (must fix): section 3, "Who sets base", and the upgraded `stored`.
2. A missing stored part read as the other tab deleting everything (must fix): section 3, the missing-part rule.
3. IndexedDB: edits during a flush, pagehide, and a download's commit (must fix): section 6, steps 1 and 3, and section 8, steps 2 to 4.
4. Kept text taken before the merge, and base on a failed write (should fix): section 3, "When base moves", and slice 2.
5. A re-key merged as a delete and an add (should fix): section 10.
6. The old-app check claimed to reload older tabs (should fix): section 11.
7. Gaps in the table: `courses`, seven unlisted parts, a score entry with no key, student and assessment order (should fix): sections 4 and 5.
8. The broadcast replacing a tab's queued text (should fix): section 8, step 5, dropped.

Second pass (Dec 17), on the revision: fix first. It found findings 2, 4, 6, 7 and 8 answered and most of 1 and 3, with these still open, now answered:

1. `baseValue` taken from memory after an IndexedDB write completes, holding edits not yet written (must fix): section 3, base is the value of the text written.
2. The pagehide rule could never see another tab's write (must fix): section 8, step 3, pagehide writes no part.
3. A download's `begin` too late and blind, and `NewerCopy` dropping the cache for the page (must fix): section 8, step 4.
4. Parts removed as their normal empty state read as a wipe (must fix): section 3; that answer was replaced in the third pass (item 2 below).
5. Read upgrades that cannot run inside a merge (should fix): section 3, "Read upgrades inside a merge".
6. Learning-map re-keys missing from `_idRekeys` (should fix): section 10.
7. Read-then-write writers with no `adopt` (should fix): section 3, "Who sets base".
8. A save's fallback baseline read before the merge (should fix): section 6, step 2.

Third pass (Dec 17), on the second commit: fix first. Pagehide, the download's recorded base, both re-key maps and the pure read upgrades held. Three problems came from the second commit's own fixes, and two more were found:

1. The fallback baseline read after the write, so a save with no server baseline sent nothing (must fix): section 6, step 2, the base before the write with `theirs` applied.
2. The missing-part rule keyed on `bundle-meta`, which Demo Mode and local-id classes lack and eviction can leave behind (must fix): section 3, a missing or broken part is written whole, with no merge.
3. The value `ClassCache.set` keeps held by reference (must fix): section 3, "When base moves", a copy.
4. A completed download never moving base (should fix): section 8, step 4.
5. `adopt` after a read of this tab's own queued text (should fix): section 3, "A read moves base only when it reads what is stored".

Fourth pass (Dec 17), on the third commit: fix first, on one point. The third-pass answers held, but the copy rule covered only `ClassCache.set`:

1. A base value held by reference at load and in localStorage, so an in-place edit went missing from the next `diff` (must fix): section 3, base is a text and its value is worked out only when a merge needs it.
2. The cost of copying on every save (should fix): gone with 1.
3. After a skipped commit, the next flush counting the download as this tab's edit (should fix): section 8, step 4, nothing flushes until a commit completes.
4. A broken sentence in "When base moves" (should fix): rewritten.

Fifth pass (Dec 17), on the fourth commit: fix first, on one small point. Text-only base held in sections 3, 6, 7 and 10.

1. After a skipped commit no commit could ever complete again, and the guard judged typed marks against a base from before the download (must fix): section 8, step 4, the skip makes the stored texts it read the new base.
2. No test that base rebuilt from text equals memory (should fix): section 13, slice 1.

Sixth pass (Dec 17), on the fifth commit: **sound**, with one should-fix. Nothing is lost and the earlier answers hold.

1. Flushing rarely starting again while the other tab keeps editing, because the next download compared against a base the other tab had already replaced (should fix): section 8, step 4, the download reads what is stored just before its fetch.
