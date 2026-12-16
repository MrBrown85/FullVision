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

The move is live, but its clean-up (`device-only-to-server-plan.md`, slice 12) is 30 days away, so `shared/storage-kinds.js` still carries 18 `has` notes and the load-time sends still run. Today a device holds only these that the server lacks:

1. **The outbox**: `fv-outbox` in IndexedDB, or `fv-sync-queue-v1`, `fv-sync-dead-letter-v1`, `fv-oq-j:` and `fv-idmap-v1` in localStorage. Its own store, never touched here.
2. **Waiting or refused work, in localStorage**: `gb-category-draft-`, `gb-quiz-unsent-`, `gb-quiz-pictures-`, `gb-bulletins-pending-`, `gb-bulletins-returned-`, `gb-handout-uploads`, `gb-work-uploads`, `gb-work-dropped`, `gb-cards-printed-here`, `gb-comment-templates-removed`, and the set-aside `gb-core-self-held-` and `gb-goal-dates-held-`. None is a copy; none moves.
3. **Locks and marks in `gb-bundle-meta`**: `dirty`, `noSendUp`, `lastOpenedAt`. No teacher content.
4. **Copies on a device that has not loaded the class since the move.** Its `has` parts (term ratings, class settings, report layout, notes, modules, withdrawn students and the rest), and `core-self` and `goal-dates` before their set-aside has run, can still hold something the server lacks. The first load on the new build sends it. This is the one case that needs care (below).
5. **Demo Mode**: every key. No server, by design (rule 4).

A row or a student made on this device whose create waits in the outbox is in a copy and in the outbox. The outbox keeps the create; the copy is a cache of it.

## What changes

- **Moves to IndexedDB: the plain class copies only.** `CACHED_CLASS_COPIES` in `shared/storage-kinds.js` is `PLAIN_CLASS_COPIES` less `bundle-meta`: students, categories, assessments, scores, statuses, rubrics, rubric checks, prints, overrides, flags, goals, reflections, quick observations, summaries, grade returns, DIBELS, goal dates, core self-assessments, removed sections. Scores are the 1.1 million characters that filled Safari. When slice 12 deletes the `has` notes, the list grows by itself, and the other parts follow without a new design.
- **Stays in localStorage:** every `has` part (small, and the only place their extra data is), `bundle-meta` (the class's record: owner, version, savedAt, `dirty`, `noSendUp`; it answers at once, at start, before IndexedDB opens), the teacher's lists (`courses` is read before anything can wait), only-here values, view settings and Demo Mode.
- **Why nothing that exists only on the device enters the cache.** The cache may be thrown away at any time (full, refused, closed by Safari, another tab, a doubt). So it holds only what a download brings back whole. The rule that keeps this true is one already in the code: **a class enters the cache exactly when today's stale purge may remove its plain copies** (`saved-copy-cleanup.js`: the outbox holds nothing and its set-aside has run, `_removable`). A class that fails the test stays in localStorage as today until a later load passes it.

## The shape

One new file, `shared/class-copies-idb.js`, behind `ClassCopies` as a second backend. The doorway's `get`, `set`, `remove`, `has` stay synchronous.

- **Database `fv-class-copies`, version 1, two stores.** `part`: key `[class, part]`, value the text as today (no per-student records: one write is asynchronous and one change in 1.1 million characters costs nothing a teacher feels; the Dec 15 plan's per-student records are dropped). `stamp`: key `class`, value `{ owner, version, savedAt, store }`.
- **Memory.** `ready(cid)` reads the class's parts and stamp into a `Map` once. `get` answers from memory. `set` changes memory at once and queues one write for that part; writes for the same part join, and go out at the next idle moment and on `pagehide`. A failed write never throws to the caller (it is a cache; see Room).
- **Which backend answers a class** is written in `bundle-meta` (localStorage): `store: '<the cached parts, joined>'`, set in the same write as `version`. No `store`, or one that names a different list of parts, means localStorage, as today. Another list of parts makes the cache unusable, so the class is downloaded again.
- **A download is one transaction**: its parts and its stamp. During a download, `set` for a cached part goes to memory only; the class's `bundle-meta` write (`version`, `store`) is the download's last step, and the transaction is committed with it. The old localStorage parts stay untouched until the commit lands, then are removed (see Old copies).
- **A copy is usable only if three things agree.** `bundle-meta` says `store` is this list; the stamp's `version` and `owner` equal `bundle-meta`'s and `_teacherId`; every cached part parses. Anything else: `_savedCopyUsable` says no, and the class is downloaded. This one check replaces the whole fresh-or-stale machinery of the first part 2: if the tab closes before a commit, the stamp is behind `bundle-meta`, and the copy is simply not used.
- **`dirty` stays in localStorage, written first**, as today (`_markSavedCopyDirty`, before an edit's first `set`). It is cleared only by a download, never by a write's commit. A tab closed before an edit reached IndexedDB leaves a dirty class, which is checked against the server in full. This is why no second mark is needed.
- **Build switch `classCopiesIdb`**, as `outboxIdb` is; a device can turn it off (`fv-build-classCopiesIdb` is `'0'`), and classes then go back to localStorage by the same rule: `store` is dropped and the next load downloads.

## Start-up

- `initData` already waits for `v2Queue.ready()`. It also waits for `ClassCopies.ready(cid)` before `_savedCopyUsable`, `_hasLocalCopy`, `_loadSavedCopy` or any draw. The open class first; other classes as they load.
- **A reader before `ready` answers "no copy", never an empty class.** For a class whose `bundle-meta` says `store`, `get` before `ready` returns `null`; it never falls back to the old localStorage value, which is older. The builder lists the readers that can run before `initData` and says for each why it waits or need not: `_hasLocalCopy`, `_savedCopyUsable`, `_loadCourseFromLS`, `ClassCopies.classes`, the 14-day purge, `device-only-held.js`, the dashboard and class-list readers. The class list (`courses`) and the records they key off stay in localStorage, so the first draw is as fast as today. The counts in `device-only-held.js` read memory; they understate for classes not yet read, and they count device-only data, which the cache never holds.
- **Offline start.** `ready` reads IndexedDB, so a cached class opens offline as before. A class with no `store` still opens from localStorage.
- **Safari loses or closes the database.** Use the outbox's handling (`outbox-idb-store.js`: the same 4-second limit `OutboxIdb.LIMIT_MS`, close on `onversionchange`, a database that will not open). The answer is the same for a cache: `ready` resolves with nothing, the class is not usable, the class downloads. Offline, with the database gone, that class does not open until the device is online. Nothing is lost (the server has it, and the outbox is a separate database whose own handling is already built). It is the one case worse than today.

## Old copies: not moved

**Not moved: a class's old localStorage copy is thrown away after its first download into the cache, never converted.** A move reads and rewrites a copy that may be wrong, which is what the first part 2 spent 2,100 lines protecting. A cache has no such duty.

- A class is on localStorage until a load on the new build passes the entry test above. Its download then writes the cache (one transaction), and **after the commit** removes its old cached-part keys with the purge's own `_removePlainCopies` path. Never while the outbox holds a save; the same gate.
- **Offline on the evening of the release.** A class not opened online since still has its old copy and opens from it, as today. Nothing needs a conversion to work offline. The first online open of each class pays one full download: a few hundred milliseconds to a second for a big class.
- A tab of the old build can still write old keys. Each load looks again and removes a class's old plain keys once the cache is in place. Part 3 sweeps the rest.
- A copy with `has` data, or whose set-aside has not run, fails the entry test and keeps today's behaviour. That is the whole reason it is safe on a device that has not yet loaded since the move: its extra data is still where the load-time send reads it.

## Room

- **IndexedDB full or refused** (`QuotaExceededError`, a write error, a transaction aborted): the class's cache is dropped (its stamp removed in memory and, if it can be, in the store; `bundle-meta` is made unopenable with `_makeClassUnopenable`). The page keeps working from memory this session; the class downloads at its next opening. No red dot, no message.
- **Making room.** One try: remove the stamps and parts of the classes opened longest ago, one at a time, never the open class and never while the outbox holds saves; retry the write once; then give up as above. Only `fv-class-copies` is touched. **Never the outbox**, which is another database, and never a localStorage only-here value.
- If localStorage is full, only `has` parts, `bundle-meta` and the outbox's fallback are affected, as today; `bundle-meta` and `has` parts are small, and a failed one still marks the class unopenable (`_copyKeyUnsaved`). The false red dot of Dec 14 (a failed `gb-bundle-meta` or `gb-config` write) goes with it: a failed copy write never turns the dot red; only an only-here write does.
- `navigator.storage.persist()` is asked once after sign-in; the answer changes nothing on screen. Once a day a device past half its quota reports sizes by kind to Sentry (`device-only-count.js`'s report), no ids.

## Two tabs and two devices

- **Another device changed the class:** `_startClassCheck` sends the stamp's `version`; the server answers `not_modified` or the new class. A new class replaces the cache whole (one transaction).
- **Two tabs.** The transaction writes a stamp only if the stored `version` is not newer than its own; an older download never replaces a newer one, and the tab that lost marks its `bundle-meta` unusable, so it downloads at its next opening. Edits in two tabs go to the server through the outbox as today; the cache is a copy of what each tab saw, and a dirty class is checked against the server in full. A tab does not read another tab's cache while open: memory is its own. A `BroadcastChannel` is not needed.
- A copy never wins over the server: a version or owner that does not match, or a dirty mark, means the server answers.

## Sign-out and shared computers

The copies are student data. Every place that clears `gb-` keys also clears this database: sign-out (here, and in another tab), an expired session, another teacher signing in (`_scopeLocalDataToTeacher`), leaving Demo Mode, a class deleted (`_clearCourseLocalState`), the 14-day purge. Sign-out in `shared/supabase.js` deletes `fv-class-copies` beside `fv-outbox` with its existing `_deleteDatabase`; a tab holding it open closes on `onversionchange` and empties first. A stamp's `owner` is checked on every read, so a copy of another teacher is never shown even if a wipe failed.

## What could be lost

Case by case; the answer is nothing the server lacks, with one thing to check.

- **Cache missing, wrong, corrupt, full, refused, closed, wiped by Safari:** the class downloads. Nothing lost: the server has it.
- **A tab closed before a write reached IndexedDB:** the class is dirty (written first in localStorage), so the next open checks the server in full; the edit is in the outbox (its own store) or on the server. A part older than the edit is never shown as current.
- **A change waiting in the outbox:** no copy is removed while the outbox holds anything. If Safari loses the outbox and the cache together, the loss is the outbox's, which is already handled; the cache adds none.
- **A device that has not loaded since the move:** its old copy stays and its first load sends what it holds; the entry test is the purge's, which Colin approved in #2720. **For the reviewer to check, because the whole design leans on it:** that for every cached part, nothing reads the old localStorage value after the first download has replaced it, in particular `StudentRecordsSync.afterLoad` (self-assessments, goal dates, goals, reflections), and `_setAsideDone` covers every plain part that held device-only data before the move.
- **Downgrade to the old build** after release: it finds no copies of a cached class and downloads. Slower once; nothing lost.

## What is deleted, and when

- At a class's first download into the cache: its old localStorage cached-part keys (copies the download just replaced), after the commit.
- By the cache itself: any class's cache, any time (room, a doubt, sign-out, 14 days unused).
- Part 3, 30 days after part 2 is released (and after slice 12 of the server move, so both lines meet): the localStorage backend for cached parts, the fallback read, and a one-time sweep of old keys. Slice 12's `has` removal then adds the other parts to the cache by the same rule.

## Slices

1. **Done: the doorway** (#2719, #2720).
2. **The cache, one pull request** (about 650 lines with tests; see size). `shared/class-copies-idb.js`; `CACHED_CLASS_COPIES`; `store` in `bundle-meta`; the check in `_savedCopyUsable`; `ready` in `initData`; the download's one transaction; Room; sign-out; the build switch. **It removes copies from teachers' devices, so Colin reviews it before it merges** (CLAUDE.md rule 2), with the design above reviewed before it starts.
3. **Part 3, 30 days after release.** Remove the fallback and the old keys.

### The tests (few, each proving one thing)

- **Unit, on the fake IndexedDB** (`tests/helpers/fake-indexeddb.js`, as `tests/outbox-idb.test.js` uses it): a read before `ready` gets no copy, never an empty class; a stamp behind `bundle-meta` is not usable; an older download never replaces a newer stamp; a refused write drops the class and throws nothing; a write while the outbox holds a save removes nothing; sign-out leaves no database; a different list of parts is unusable. A test that names every cached part and fails on a key that is read outside the doorway already exists (`tests/storage-kinds.test.js`).
- **Browser, Chromium and WebKit** (one spec): a class whose copies pass 5 MB opens after a reload with the dot green and no download (`not_modified`); localStorage filled to its limit, the dot stays green moving between pages; an only-here value that cannot be kept turns the dot red; offline start from the cache; an old copy goes to the cache at the first online load and not while a save waits; a tab closed right after an edit opens dirty; sign-out leaves nothing; Demo Mode is unchanged. `perf-ab`: start-up no more than 5% slower.

## Size

About 330 lines of app code: `class-copies-idb.js` ~220, doorway ~40, data-class-bundle and purge ~50, sign-out and `storage-kinds` ~20. About 320 lines of tests. One pull request. Size limits: a new `tests/size-baseline/shared/class-copies-idb.js.json`; no existing file raised.

## Risks

- **A reader that runs before `ready`** could draw an empty class. Held by the reader list and a test whose database answers late.
- **Offline, with the database gone** (the case worse than today, above).
- **A cached part read from the old key after the download** by code that does not go through the doorway. The existing test that fails on a direct key read holds it.
- **Slice 12 landing between** the part 2 release and part 3 changes the cached list; the `store` name makes the old caches unusable, so they download again.

## Out of scope

Which classes load at sign-in. A smaller format for scores. Per-student records (dropped; one part is one record). A version on each score. Moving the `has` parts, until slice 12 removes the notes. Moving `bundle-meta` or the teacher's lists (small, and read at once).
