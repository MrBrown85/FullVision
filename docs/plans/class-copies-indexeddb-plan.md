# The Saved Class Copies in IndexedDB

Decided 2026-12-14 (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`). Follow it as written; if the code disagrees with it, stop and say so.

**Where it stands (Dec 16).** Part 1 is built: every copy goes through `shared/class-copies.js` (#2719), and a full or stale device never removes what exists only on it (#2720). Part 2 as first built (Dec 15, about 2,100 lines) was set aside: nearly all of it guarded data that existed only on the device, and two reviews kept finding ways to lose it. The device-only move to the server then went live (`device-only-to-server-plan.md`, #2753 and #2760). **Part 2 is rebuilt small, as a cache**: a copy that is wrong, missing or unreadable is thrown away, and the class is downloaded again. This plan is that design; it needs an independent review before a builder starts (the design-review rule, Dec 15).

## What is wrong today

`_safeLSSet` and `_safeParseLS` (`shared/data.js`), and about 60 direct reads in `shared/data*.js`, keep each part of a class as one localStorage value, `gb-<part>-<class id>`.

1. **Full at 5 MB.** The whole site shares it. At the limit `_evictOldestSavedCopy` removes one other class's plain copies, tries once more and gives up.
2. **A false red dot.** A failed write that is not labelled `copy` or `background` goes into `_storageFullKeys`, and `getSaveProblem` turns the dot red. Opening a class writes `gb-bundle-meta-…`, and moving between pages writes `gb-config`, both unlabelled.
3. **Rewritten whole.** One changed level rewrites every score of the class, 1.1 million characters in the largest seen.

## Three kinds of value

Every localStorage key the app writes is one of these. Slice 1 lists them all, in a table the code uses and a test reads.

| Kind             | Examples                                                                      | Where                  | When it cannot be kept                                 |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------ |
| **Copy**         | scores, statuses, rubrics, term ratings, grade returns, students, assessments | IndexedDB              | Never red. The class is downloaded at its next opening |
| **Only here**    | a category draft, an unsent quiz, a bulletin waiting to post                  | localStorage, as today | Red                                                    |
| **View setting** | the open class, filters, sort order, closed modules                           | localStorage, as today | Never red                                              |

## What still lives only on a device (checked in `shared/` on main, Dec 16)

The move is live, but its clean-up (`device-only-to-server-plan.md`, slice 12) is 30 days away, so `shared/storage-kinds.js` still carries 18 `has` notes. Today a device holds only these that the server lacks:

1. **The outbox**: `fv-outbox` in IndexedDB, or `fv-sync-queue-v1`, `fv-sync-dead-letter-v1`, `fv-oq-j:` and `fv-idmap-v1` in localStorage. Its own store, never touched here.
2. **Waiting or refused work in localStorage**: `gb-category-draft-`, `gb-quiz-unsent-`, `gb-quiz-pictures-`, `gb-bulletins-pending-`, `gb-bulletins-returned-`, `gb-handout-uploads`, `gb-work-uploads`, `gb-work-dropped`, `gb-cards-printed-here`, `gb-comment-templates-removed`, `gb-core-self-held-`, `gb-goal-dates-held-`. None is a copy; none moves.
3. **Locks and marks in `gb-bundle-meta`**: `dirty`, `noSendUp`, `lastOpenedAt`. No teacher content.
4. **The `has` parts** (term ratings, class settings, report layout, notes, modules, custom tags, learning map, withdrawn students and the rest) on a device that has not loaded the class since the move: the first load sends what they hold.
5. **Demo Mode**: every key. No server, by design (rule 4).

A row or student made on this device whose create waits in the outbox is in a copy and in the outbox. The outbox keeps the create; the copy is a cache of it.

## What moves

**Exactly the 14 parts a class download writes and that have no `has` note:** students, categories, assessments, scores, statuses, rubrics, rubric-checks, rubric-prints, overrides, flags, goals, reflections, quick-obs, student-profile-summaries. They are `CACHED_CLASS_COPIES`, a list written out in `shared/storage-kinds.js` (not computed from `PLAIN_CLASS_COPIES`), with a test that each is a copy with no `has` note and that `_persistLoadedField` (the download's write, `shared/data.js:1572`) writes each. Scores are the 1.1 million characters that filled Safari.

**Everything else stays where it is:** the other plain parts a download does not write (grade-returns, dibels, goal-dates, core-self, removed-sections: each is read again when asked for), every `has` part, `bundle-meta` (the class's record; it answers at once, before IndexedDB opens), the teacher's lists (`courses` is read before anything can wait), only-here values, view settings and Demo Mode.

**Why nothing that exists only on the device enters the cache.** The 14 parts hold only what a download brings back whole, and a change waiting in the outbox is in the outbox. So the cache may be thrown away at any time. This is why the first design's entry test (the purge's `_removable`, `_setAsideDone`, the dead-letter gate) is gone: no part the cache holds carries device-only data. Builder: check by reading `_bundleToCache` and `StudentRecordsSync.afterLoad` that goals and reflections are written from the server's answer and nothing reads their old localStorage value after the first download.

## The shape

One new file, `shared/class-copies-idb.js`, a second backend behind `ClassCopies`. `get`, `set`, `remove`, `has` stay synchronous.

- **Database `fv-class-copies`, version 1, two stores.** `part`: key `[class, part]`, the text as today (no per-student records: a write is asynchronous, and one change in 1.1 million characters costs nothing a teacher feels). `stamp`: key `class`, value `{ owner, version }`.
- **Memory.** `ready(cid)` reads the class's parts and stamp into a `Map` once. `get` answers from memory. `set` changes memory at once and queues one write for that part; writes for the same part join and go out at the next idle moment and on `pagehide`.
- **Which backend a class uses is in `bundle-meta`** (localStorage): `store: { parts: '<the 14, joined>', owner, version }`. For such a class the meta has **no top-level `owner` or `version`**, as `_makeClassUnopenable` leaves it, so an older build's `_savedCopyUsable` says no and downloads, instead of trusting old keys that are out of date. One accessor reads owner and version from either place. A different `parts` list means the cache is unusable: the class downloads.
- **A copy is usable only if** `store.parts` is this list, the stamp's `owner` and `version` equal `store`'s and `_teacherId`, and every part parses. Anything else: the class downloads. If the tab closes before a download's commit, the stamp is behind `store`, and the copy is simply not used.
- **Old keys are left alone.** A download into the cache never removes the class's old `gb-<part>-<class>` keys. A tab on the older build still reads them (removing them makes it read scores as `{}`: `shared/data-server-rows.js:357-363`, then `GradeState.afterWrite`, `shared/grade-state.js:261-310`, un-returns or re-returns grades; `saveRubricChecks`, `shared/data-rubrics.js:648`, reads the same way). They go by the 14-day purge, by quota eviction (as today) and at part 3. Until then they are stale, and the new build reads them nowhere (see routing, below).
- **Dropping `store`** (room trouble) **never changes where an open tab reads.** The tab keeps routing on its memory until the page reloads. **The record then stays unopenable until reload, and a later download in that tab does not write a top-level `owner` or `version`** (`shared/data-class-bundle.js:239-247`): the old keys are stale, so a record that says they are current would be wrong. The tab keeps working from memory and the next page load downloads into the cache again (the simpler choice over writing the 14 old keys with it). The build switch `classCopiesIdb`, as `outboxIdb`, is read at page load: off, the page uses today's localStorage path for the 14 parts and a class downloads first, since no record of an older cache is trusted.
- **Top-level `owner` or `version` present means the cache is unusable.** An older build's `_saveClassMeta` merges them back into the record (`shared/data-class-bundle.js:240-246, 349`); the new build then sees both and downloads. `_makeClassUnopenable` (`:335-341`) deletes `store` as well as `owner` and `version`.

### A download: begin, commit, abort

- **Begin and abort are explicit, around `_bundleToCache`** (called at `shared/data.js:3813`): `ClassCopies.beginDownload(cid)` before it, `abortDownload(cid)` if it throws or the download is skipped (`st.skipped`). `_persistLoadedField` has other callers (`data-observations.js:145, 183`, `data-quiz-later.js:79`, `data-categories.js:165`, `data-overrides.js:27`, `data-student-records.js:225`, `backup-restore.js:951`), so it never starts or ends a download. Between begin and commit, `set` of a cached part goes to memory only.
- **Commit takes each part's text from `_cache[field][cid]`, what the download put in memory, never from the doorway's memory alone.** `_persistLoadedField` skips text that is unchanged (`shared/data.js:1581-1589`), so on a first download only the changed parts are staged, and the doorway may hold nothing for the rest. Commit serializes each of the 14 from `_cache` (`{}` or `[]` only when the downloaded data really is empty) in one transaction with the stamp. **If any of the 14 is missing from `_cache`, nothing is committed**: a cache with a part missing would open a class with no scores (the Nov 18 IE 0% fault). A usable cache has all 14 records, and the usable check requires it. **A part that fails to parse makes the stamp unusable until a download lands**; it is not read again as if it were fine.
- **No commit while `_hasUnsentWrites()`.** A start with unsent edits no longer opens the old copy (`shared/data.js:1419-1424`), so `_doInitData` applies the server's answer without them and `_bundleToCache` writes `dirty: false` (`shared/data-class-bundle.js:239-247`). Such a download writes no `store`, no stamp and no top-level `owner` or `version` (as when `store` drops), so a tab on the older build cannot open its old keys as the server's current version; the class stays unopenable until a download after the outbox has drained commits.
- **Commit** is at the step that writes the version (`shared/data-class-bundle.js:232-249`, the branch with no `st.skipped`): the transaction above, and `bundle-meta` gets `store` with the same version in the same step. The stamp is written only if the stored `version` is not newer than its own.
- **Abort:** the staged list is dropped. Memory holds the new values; the stored parts and stamp are the old, consistent pair, and `bundle-meta` is untouched, so the next open checks the server. A part an edit writes later in the session goes alone (an edit, below) and the class is dirty, so that check is in full.
- **An edit's write** puts one part, no stamp, no version check. Only a download has a stamp check. Its safety is the dirty mark, below.

### Dirty, and a tab closed early: the behaviour, stated

`dirty` stays in localStorage, written first (`_markSavedCopyDirty`, before the edit's first `set`), and is cleared only by a download. `_savedCopyUsable` ignores `dirty` (`shared/data-class-bundle.js:362-371`) and `_initClassData` opens the copy (`shared/data.js:1419-1424`), then checks the server. So a tab closed after an edit but before the IndexedDB write reopens **showing the old value of that part until the outbox drains**, then the server's. Online that is seconds. **Offline the old value shows the whole session**, until the device is online and the outbox drains. The change is in the outbox, its own store; nothing is lost, but the teacher may see the edit missing and make it again (last one wins). Today the tab shows the edit, because localStorage writes at once. It is a real regression, in one rare case. **Tests:** change a score, close before the write commits, reopen online: the old value, then the new after the outbox drains; and offline: the old value stays and the outbox still holds the change.

## Start-up

- `initData` already waits for `v2Queue.ready()`. It also waits for `ClassCopies.ready(cid)` before `_savedCopyUsable`, `_hasLocalCopy`, `_loadSavedCopy` or any draw. The open class first; other classes as they load.
- **`get` on a cached class that is not ready returns `null` in the app, and throws in tests** (a flag the test setup sets), never the old key's stale value and never an empty class. Readers can run at any time (`shared/data-roster.js:10-14`, `shared/data-shape-upgrades.js:213-216`), and two memoize an empty answer (`shared/data-dibels.js:11-15`, `shared/data-draft-returned.js:446-455`). Dibels is not cached, so it is unchanged; the builder runs the suite with the throw on, fixes each reader it finds (wait for `ready`, or not memoize), and lists the rest in the pull request.
- The class list (`courses`) and `bundle-meta` stay in localStorage, so the first draw is as fast as today.
- **Offline start.** `ready` reads IndexedDB, so a class with a usable cache opens offline as before. **The new build never reads the old keys for the 14 parts** (nor does it adopt them): a class with no usable cache downloads.
- **Safari closes or loses the database.** A transaction that fails because the connection was closed (`InvalidStateError`) reopens it **once** before the class's cache is dropped (the outbox handles only `onversionchange`, `shared/outbox-idb-store.js:88`). A database that will not open within `OutboxIdb.LIMIT_MS` (4 s) is treated as gone. After `versionchange` or a signed-out message the store is closed for good: **the `pagehide` flush never reopens it**.
- **Routing for a class with no `store`, before its first download.** `ClassCopies` has one rule: with the build switch on, the 14 parts are read and written only through the cache; a class with no `store`, or an unusable one, has no copy, so `_savedCopyUsable` says no and it downloads; during that download, `set` goes to memory and the commit above. The 14 old keys are never read, and never written, by a new build with the switch on. **With the switch off the page runs today's path: the 14 parts read and write localStorage as now, and a class downloads first** (no record from the cache is trusted, so it never opens from old keys that a cached session left stale).
- **A load that fails with no usable cache** (offline, but also a server error or a timeout; never cached since the update, database gone, version mismatch, corrupt). `_courseLoadFailed` would call `_loadCourseFromLS` (`shared/data.js:3893-3900, 3976-4019`) and draw an empty class as current. For every failed load with no usable cache, offline or not, instead the class shows one plain state, **"This class needs a connection to open the first time after the update."**, and draws nothing else; no edit is possible, because nothing is open. `_loadCourseFromLS` must not run for a class that has no usable cache, after any failed load. This is rare (the new build arrives online) and loses nothing; the class opens when a load succeeds (a retry, or the device back online); the message says "connection" for offline and "could not be loaded, try again" for a server error or timeout. There is no `adoptOld`, no read-only mode and no read of old keys, so none of those problems exist. **Regressions, whole:** (a) a class not opened online since the update does not open offline, the evening of the release included, until the device is online once; (b) the same for a device whose database Safari lost; (c) the tab-closed-early case above.

## Room

IndexedDB full or refused: the class's cache is dropped (the write fails quietly, the stamp is not written, `bundle-meta` loses `store` through `_makeClassUnopenable`), **and the parts stay in memory** so the open class keeps working this session; it downloads at its next opening. No red dot, no message, no other class touched, never the outbox. A failed copy write never turns the dot red; only an only-here write does, which fixes Dec 14's false red from `gb-bundle-meta` and `gb-config` writes. A localStorage-full device still has the old keys and `has` parts, which fail as today. **The daily Sentry size report stays** (item 4 of the Dec 14 decision): once a day, a device whose localStorage passes 2.5 million characters, or whose IndexedDB use passes half its quota, reports sizes by kind, no ids, through `device-only-count.js`'s existing report (about 20 lines). **Cut from the first design:** making room by removing other classes, and `navigator.storage.persist()`.

## Two tabs and two devices

- **Another device changed the class:** `_startClassCheck` sends the stored `version`; the server answers `not_modified` or the new class. A new class replaces the cache whole in one transaction.
- **Two tabs.** A download's transaction never replaces a stamp with an older version; the tab that loses sets its `bundle-meta` unusable and downloads at its next opening. Edit writes have no such check: two tabs editing the same part overwrite each other's copy of it, as they do in localStorage today. The cache is a copy of what each tab saw; the server is the record, and a dirty class is checked against it in full. No `BroadcastChannel`.

## Sign-out and shared computers

The copies are student data. **Slice A ships first, one release before the cache.** The database is deleted in the three places every wipe goes through: `ClassCopies.clear()`, `_clearDeviceData` and `_removeSavedClassData` (`shared/supabase.js:307, 438`; the second is what an expired or revoked session reaches through `_leaveSignedOut`, `:375-391`), each beside `fv-outbox`'s delete (`:512`, `_deleteDatabase`). That covers sign-out, another teacher signing in (`_scopeLocalDataToTeacher`), `startDemoMode` (`shared/sign-in.js:59`, called from `shared/login-auth.js:457` and `teacher-mobile/shell.js:271`) and leaving Demo Mode with no Supabase (`shared/data-demo.js:164`). A tab holding the database open closes on `versionchange`. Reason: a device returned to an older build after the cache shipped would otherwise sign out and leave it. **The start-up sweep is the real sign-out guarantee**: `clear()` and the other deletes cannot always finish before the page navigates away. The sweep runs at start-up on every page that loads `data.js` (Demo Mode included) and on `login.html`, and it deletes the database if no `gb-bundle-meta` names a store, and, once open, deletes records of classes whose meta is gone or whose `store` does not name them (`_dropClassMeta` leaves such records). **In slice A's build nothing names a store, so its sweep deletes the database at every start.** A rollback from B to A therefore ends the B tabs' caches for the session (they keep their memory; their next open downloads). That is the intended price.

Once the cache ships: a class deleted (`_clearCourseLocalState`), `_purgeUnlistedCourseData` (`shared/data-landing.js:212-214`, kept as it is, and its `removeClasses` also drops each unlisted class's cache), leaving Demo Mode, an expired session, and the 14-day purge all drop the class's cache. **Every removal of old keys touches localStorage only** (`ClassCopies.removeLocal`); `_removePlainCopies` (`shared/saved-copy-cleanup.js:52-56`) calls `ClassCopies.remove` and `_makeClassUnopenable`, and `ClassCopies.remove` would hit the cache, so it is changed to the local-only call. The purge's `has()` check (`_hasPlainCopy`) runs before `ready`, so for a class with `store` it asks `bundle-meta`, not the cache. A stamp's `owner` is checked on every read.

## What could be lost

The answer is nothing the server lacks.

- **Cache missing, wrong, corrupt, refused, closed, wiped:** the class downloads; offline it shows the one connection message (the regressions above). The server has everything.
- **A tab closed before a write reached IndexedDB:** the old value shows until the outbox drains (above); the change is in the outbox.
- **A change waiting in the outbox:** nothing here touches the outbox. If Safari loses the outbox and the cache together, the loss is the outbox's, already handled.
- **A device that has not loaded since the move:** its old keys and its `has` parts are untouched, and the first load sends what they hold, as built. The new build reads the `has` parts as today and never the 14 old keys.
- **Downgrade to the older build:** `store` classes carry no top-level owner or version, so it downloads each class and writes the old keys again. Slower once.

## What is deleted, and when

- By this build: nothing in localStorage. The cache is the only thing it removes (a class's cache, at room trouble, a doubt, sign-out, deletion or 14 days unused).
- Old keys: by the 14-day purge and quota eviction as they run today; part 3 sweeps the rest.
- **Part 3, 30 days after the cache is released and after slice 12 of the server move:** the localStorage backend for the 14 parts, and one sweep of old keys. Slice 12's removal of the `has` notes then lets the other parts join the list by a pull request of their own.

## Slices

1. **Done: the doorway** (#2719, #2720).
2. **A. Every wipe path deletes `fv-class-copies`**, and the start-up sweep. Released before B.
3. **B. The cache**, one pull request, after A is released. `class-copies-idb.js`, the list, `store`, the usable check, `ready` in `initData`, begin/commit/abort, the connection state, local-only removals, the switch. **It stops writing the class's parts to localStorage and removes copies, so Colin reviews it before it merges** (CLAUDE.md rule 2); the design is reviewed again after this revision before a builder starts.
4. **Part 3**, as above.

### The tests, few, each proving one thing

- **Unit, on the fake IndexedDB** (`tests/helpers/fake-indexeddb.js`, as `tests/outbox-idb.test.js`): `get` on a not-ready cached class throws in the test setup and is `null` in the app; a stamp behind `store` is not usable; an older download never replaces a newer stamp; a skipped or throwing download writes nothing; a first download commits all 14 parts though some were unchanged, and one missing part commits nothing; `store` dropped mid-session leaves an open tab reading memory; a record with a top-level `owner` is unusable; a start with unsent edits commits nothing and leaves the stamp unusable; a failed online load with no cache draws no empty class; a later download after `store` dropped writes no top-level owner or version; commit takes text from `_cache`, and a part missing there commits nothing; a part that fails to parse leaves the stamp unusable until a download lands; a refused write drops the class, throws nothing and the parts stay in memory; a closed connection reopens once; after `versionchange` the flush never reopens; the removal functions leave the cache alone and touch localStorage only; a database no `bundle-meta` names is deleted at start-up.
- **Browser, Chromium and WebKit, one spec:** a class over 5 MB opens after a reload with the dot green and no download (`not_modified`); localStorage full, the dot stays green moving between pages; an only-here value that cannot be kept turns the dot red; offline start from the cache; offline with no usable cache shows the connection message and draws no class; a tab closed right after an edit (the test above); sign-out leaves nothing; Demo Mode unchanged. `perf-ab`: start-up no more than 5% slower.

## Size

Slice A about 80 lines with its test (three wipe paths and the login sweep). Slice B about 320 lines of app code (`class-copies-idb.js` ~200, doorway ~40, `data-class-bundle`, `data.js` and purge ~50, list and switch ~10, size report ~20) and about 300 lines of tests. New size limit `tests/size-baseline/shared/class-copies-idb.js.json`; none raised.

## Risks

- A reader that runs before `ready`, held by the throw in tests and the reader list.
- The tab-closed-early window (stated above).
- A cached part read from its old key by code outside the doorway, held by the test that fails on a direct key read.
- The cached list changing at slice 12: the `parts` name makes older stamps unusable, so those classes download again.

## Out of scope

Which classes load at sign-in. A smaller format for scores. Per-student records. A version on each score. Moving the `has` parts, `bundle-meta` or the teacher's lists. Making room and `persist()` (cut).
