# Two Tabs on One Class: Design

Status: not built. An independent review found it sound on its sixth pass (Dec 17 2026; the review rounds are in git history). It waits only for Colin's answers in section 15. It replaces the closed fix in PR 1263.

No grade math changes and nothing is deleted on the server. A tab may now keep another tab's change where today it throws it away, which changes which marks a saved copy holds, so Colin reviews it (CLAUDE.md rule 2).

## 1. The fault (checked Dec 17 on `main`)

Two tabs share one saved copy of a class; each also holds its own copy in memory. A tab hears another tab's save over `td-data-sync` but reloads from the server only after 2 quiet seconds with an empty outbox (`_waitForQuietCourse`): never offline, and never in Demo Mode. Until then it saves from its old copy.

- **F1.** Tab A fills a column. Tab B types one mark. The guard blocks B's save, and B's mark is not saved on the device.
- **F2.** Tab A adds a piece of work and 30 marks. Tab B renames another piece. A's work and marks are gone from the saved copy (signed in, the server keeps them; in Demo Mode they are lost).
- **F3.** Any list tab B saves overwrites the one tab A saved a moment before.

With `classCopiesIdb` on, each tab holds its own copy of the 14 cached parts and writes a whole part to IndexedDB with no check (`shared/class-copies-idb.js`, `putQueued`): the last tab to write a part wins it.

## 2. Why the doorway

Every saved-copy write now goes through `_saveCopy` or `ClassCopies.set`, `trySet` and `commit` (`shared/class-copies.js`), and `tests/storage-kinds.test.js` fails on any other file that reaches a copy's key. So the catch-up moves into the doorway and no writer can skip it. Wipes still remove keys directly; section 3's rule for a missing part covers them. An older build is the one writer the doorway cannot change (section 11).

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

Because `baseValue` is `baseText` put through the same upgrades the load used, it is in the same shape as `mine`, this tab's memory, so an upgrade done on read is never counted as this tab's edit. The change is worked out from two values of this tab's own, so it can never contain another tab's data.

**When base moves.** Only after a write succeeds, and only to the text written, the merged text when it merged. `ClassCache.set` already keeps the queued text, so an IndexedDB flush that completes in a later task adopts the text it wrote, not memory as it is by then. An edit typed between the flush and its completion is not in that text, so it is still this tab's change in the next `diff`. A write that fails (storage full, a refused transaction) leaves base where it was.

`base` generalises what the app already keeps for scores and statuses (`_keptText`, `_keepText`, `shared/data-server-baseline.ts`). In slice 2, `_keptText` becomes a reader of `baseText`. Today `_safeLSSet` keeps the text it was handed before any merge (`shared/data.js`, `_safeLSSet`); after slice 2 it keeps the merged one, so a save with no server baseline never sends the other tab's rows again.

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
4. Bumps the grade data version (`bumpGradeData`, naming no student: another tab's change can be any student's, so a one-student save that merged names none either) for a grade part, and asks for one redraw through the existing `_invalidateAndRerender`. The redraw waits for 2 seconds with no edit here, the quiet `_waitForQuietCourse` uses, so it never redraws under a teacher's typing. It does not wait for the outbox to empty, as that function does, so it also redraws offline. Memory already holds the merged change, so a save made before the redraw is right.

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
- Two devices. They meet only on the server, and the newer-wins rules (M9 to M18, and 2026121801 for marks) settle them there.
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

## 17. Parked beside this

From the design of Nov 13 for one mark saving one mark; its first part is built. None is approved; a step that changes behaviour needs Colin.

- Points, Complete and Incomplete save as one cell (`_setPointsScoreOne`, `_setCompletionMarkOne` send as `_upsertScoreOne` does), so a single mark is never blocked in a tab that is behind.
- One function writes the scores copy; on-save hooks replace `_saveCourseField`'s named calls.
- Undo skips a cell another tab has scored since.
