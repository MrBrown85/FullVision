# The Outbox in IndexedDB

Decided 2026-12-10 (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`). This is the method. Follow it as written; if the code disagrees with it, stop and say so.

## What is wrong today

`shared/offline-queue.js` keeps every unsent save in one localStorage value, `fv-sync-queue-v1` (failed ones in `fv-sync-dead-letter-v1`). Every change reads the whole value, changes it and writes it back.

1. **Two tabs.** Tabs are separate processes. A write by one tab between another tab's read and its write is overwritten. The owner taking a sent save out while a second tab queues a mark erases the mark. The data layer has already marked that cell as sent, so it is never sent again.
2. **Storage full.** The value shares localStorage's 5 MB with the saved class copies. When there is no room, `enqueue` answers `storage_full`: the mark is not queued and not sent. Seen on live once (Dec 8).

`tests/outbox-no-lost-writes.test.js` shows both, marked `it.fails`. Slice 2 flips them.

## What stays the same

- What is sent, to which function, in what order: keys, barriers, restores, blocked entries, held entries, coalescing, backoff, the failed list and its one more try after a reload. All of it is logic over a list of entries, and none of it changes.
- The public surface, `window.v2Queue`, and that it answers at once: `enqueue` returns its result, `stats()`, `has()`, `queued()` and the rest return without waiting. About 35 places in `shared/data*.js` read the outbox this way.
- One tab sends (the Web Lock, or the lease where there are no Web Locks).
- The 500-entry limit. The saved class copies, the id map (`fv-idmap-v1`) and the lease stay in localStorage.

## The shape

The file has one seam already: `_readQueue`, `_writeQueue`, `_readDead`, `_writeDead` and `clear`. Everything above it works on plain arrays. The seam changes; the logic above it does not.

### A copy in memory, and a store behind it

- Each tab keeps the queue and the failed list **in memory** (the mirror). `_readQueue()` returns a copy of the mirror, so every caller that reads, changes and writes back works as it does now. Reads never wait.
- `_writeQueue(q)` compares `q` with the mirror, entry by entry (by `id`). It updates the mirror at once and hands the differences to the **store** as a list of small writes: put this entry, delete that one.
- Every small write is **compare-and-set**: it carries the entry as this tab last saw it, and the store applies it only if the stored entry is still that. A write that loses (another tab changed or removed the entry first) is skipped and reported, and the mirror takes the stored entry instead. Nothing is ever overwritten blind.
- The store tells every tab what it applied (BroadcastChannel). Each tab applies the same small writes to its mirror at once, then confirms from the store.

### The store: `shared/outbox-store.js` (`window.OutboxStore`)

One interface, two backends.

- `load(cb)`: everything, once: entries in order, the failed list, `last_flush_at`.
- `apply(writes, cb)`: one transaction; each write compare-and-set; the answer says which were applied and what the store holds for the ones that were not.
- `onChange(fn)`: writes another tab applied.
- `clear()`.

**IndexedDB backend** (database `fv-outbox`, version 1): store `q` (key `seq`, auto-increment; unique index `id`), store `dead` (key `id`), store `meta`. Order is `seq`. A replacement (coalescing) takes the `seq` of the entry it replaces, so it keeps its place. A `readwrite` transaction on a store is the browser's own lock across tabs.

**localStorage backend:** today's two values, behind the same interface, answering at once. Used where IndexedDB is missing or will not open (private windows on some browsers), when the build switch is off, and by the unit tests that have no IndexedDB. About 30 test files read `fv-sync-queue-v1` directly; they keep working on this backend.

### The note in localStorage

IndexedDB commits a few milliseconds after `put`. A tab closed in between would lose the entry. So:

1. A new entry is first written to localStorage as `fv-oq-j:<id>`, at once. If localStorage is full, this is skipped: the entry still goes to IndexedDB.
2. When the transaction commits, the note is removed.
3. **Whoever deletes an entry from the store also removes its note**, in the same step (sent, failed, replaced, removed, cleared). So a note that exists means its entry was never deleted by anyone.
4. `load()` puts back any note whose entry is not in the store, in `created_at` order, then removes the note. By rule 3 that entry was never committed, so it cannot be an old value coming back.

### Sending waits for the claim

Today `_start` marks an entry `sent_at`, writes, and sends in the same breath. Now the mark is a compare-and-set, and the send happens **when the store says the mark was applied**. If it was not (another tab replaced or removed the entry first), the entry is not sent: the mirror takes the store's answer and the pump runs again. On the localStorage backend the answer is immediate, so timing there is unchanged.

So: an entry is sent only once it is in the store and claimed there, and a replaced entry is never sent.

### Start-up

IndexedDB opens when the script loads. Until `load` answers:

- `enqueue` works: mirror, note, and the write waits for the store.
- Nothing is sent.
- The read functions answer from what is loaded so far, which may be nothing. So **the data layer waits**: `v2Queue.ready()` is a promise, and `initAllCourses`, `initData` and every other entry into a class load await it before they read the outbox or decide anything from it (`_hasUnsentWrites`, `_waitForQuietCourse`, the saved-list-first start, the held writes, the re-keys). List every caller of the read functions and say for each why it cannot run before `ready`.

### Old tabs beside new ones

A tab still running the old build keeps using the localStorage value and the lock `fv-sync-queue-v1`.

- The new build uses its own lock and channel, `fv-outbox-v2`, so the two builds never wait on each other. Each owner sends its own store.
- The new build takes the old value's entries into IndexedDB **only when no tab holds the old lock** (`navigator.locks.query()`; without Web Locks, when the old lease is stale), then removes the old value. It checks at start and whenever it becomes owner. While an old tab lives, the old value is that tab's to send.
- Accepted: the same cell marked in an old tab and a new tab at once is sent by two senders, so the order of arrival decides, as between two devices today.

### Also

- `shared/data-rubrics.js` (about line 896) and `shared/data-student-cards.js` (about line 174) read `fv-sync-queue-v1` directly. They read through `v2Queue.queued()`.
- Sign-out (`shared/supabase.js`) deletes `fv-outbox` and the notes, as it deletes `fv-photo-queue`.
- The 5 MB limit goes for the IndexedDB backend. A quota error from IndexedDB is `storage_full`, as now.
- Build switch `outboxIdb`, on, and one a device can turn off. Off: the localStorage backend, and at start anything in `fv-outbox` is moved to the localStorage value first, so no save is left behind.

## Slices

One builder, one slice at a time; each is one pull request.

1. **The seam, no change in behaviour.** `shared/outbox-store.js` with the localStorage backend only. The queue works through the mirror and `apply`; `_start` sends on the claim's answer; `ready()` resolves at once; the two data files stop reading the value directly. Every existing test passes untouched. Prove it with `scripts/differential-run.mjs` against `main` (`--offline --two-tabs`, three seeds). Auto-merge.
2. **IndexedDB.** The backend, the notes, start-up and `ready`, old tabs beside new, sign-out, the switch. Flip the two `it.fails`. Unit tests on the fake IndexedDB the photo queue's tests use: a lost claim, a lost replacement, a note put back, a note not put back, the old value taken only when the old lock is free. Browser tests in Chromium and WebKit: two real tabs marking at once; localStorage filled to its limit and a mark still queued and sent; a tab closed right after a mark and the mark sent from the next one; a reload mid-send. `e2e/two-tabs-behind-keeps-marks.spec.js`, `sync-loop`, `phone-offline-start` and `e2e-perf` unchanged or better. **Changes how a mark is saved: Colin's review, no auto-merge, an independent review first.**
3. **Later, 30 days after slice 2 is released.** Remove the old value's import and the old names.

### What slice 1 found, and how it was built

Where the code did not match the shape above, slice 1 kept today's behaviour. Slice 2 has to decide the following.

- **Entry ids repeat.** The plan's store has a unique index on `id`, but the queue did not keep ids unique. A second save of a record whose create had not landed reused the create's entry id (`_registerPendingCreate` hands back the same `entryId`; `_writeRpc` pushes with it): a new rubric edited offline queued `upsert_rubric` twice under one id. Both entries were stored. When the first started, the queue's in-memory overlay (`_unsaved`, by id) turned both into it, and both left when it landed, so the second never went on its own: the teacher's later version was lost with nothing on the sync dot. Slice 1 names a later entry with a taken id by its id, a NUL and which one it is (`id\u00001`). **Decided Dec 10 by the fix for that loss** (`tests/queued-create-then-edit.test.js`), in two parts:
  1. **The data layer never asks for it: a later save is sent after the create, under its own key.** While a record's create waits in the outbox (queued, out, or in backoff) its entry is never written to again. A later save of the record is its own entry with its own idempotency key. It names the record by its local id, waits on that id (`blocked_on`) and is re-keyed when the create lands (`shared/data-map-helpers.js`, `_createQueued`). Not "replacing": an entry's key may already have landed with the first version (an answer lost, or a page closed mid-send, and `_clearSentMarks` leaves nothing on the entry that says so), and the server answers a key it has seen with the first answer, so a new payload under the old key would be ignored.
  2. **The queue keeps one entry for an id** (`enqueue`). The same write asked again (same endpoint and payload) joins the entry that waits: nothing is stored, and its caller gets that entry's answer. Any other write under a taken id is refused at once (`reason: 'id_taken'`), where the caller sees it and the sync dot shows it, and is never stored. Not "stored under its own key" by the queue: the queue cannot tell an update from a create, and a create sent again under a new key makes a second record. An id is free again once its entry has left, so a failed write queued again still keeps its id.
     So the unique index on `id` holds for everything the queue stores from now on. An outbox written by an older build can still hold two entries with one id; they still go as one (`tests/outbox-queue-order.test.js` puts them in storage as that build left them). Slice 2 keeps the `id\u00001` naming for reading those, or sends the later one under a new id when it copies the localStorage outbox into IndexedDB.
- **Order is the list asked for.** Matching by id alone moved entries: a held entry dropped ahead of a later one with its id, or a failed write rejected again, which goes to the end of the failed list. So a write names a place in the list as this tab last saw it. `put` changes that place, `del` empties it, `add` appends. An entry that would have to move is deleted and added. In IndexedDB terms, an `add` takes a new `seq` and a `put` keeps its `seq`. `tests/outbox-queue-order.test.js` checks, after every save in seeded two-tab runs, that the stored text is the list the queue asked for.
- **`save` writes.** On localStorage every save writes the value back, even unchanged (a dismiss with nothing failed leaves `"[]"`). Each save carries `{ store, op: 'save' }` for that. IndexedDB can ignore it.
- **`load(cb, list)`.** It takes an optional `'q'` or `'dead'`, so a read reloads only the value it read before (`tests/work-outbox-once.test.js` counts those reads). Its answer also carries each value's text (`text`), which the mirror keeps instead of a copy.
- **`OutboxStore.open()` and `OutboxMirror.open(store, onLost)`** (`shared/outbox-mirror.js`). `open()` gives each loaded copy of the queue its own store, as each unit-test "tab" needs, and is where slice 2 picks the backend. The mirror is its own file because `offline-queue.js` is at its size limit. Reads hand the caller the lists the store has just parsed; the mirror keeps the text and parses it only when a save compares with it. So a read costs one parse, as before, and a caller's changes never reach the mirror. A save costs about twice what it did, measured on 490 entries: about 1.8 ms against 1.0, because the mirror and the store each parse the last text once. Sharing that parse would let the two share one object.
- **`onChange` is not wired.** On localStorage it never fires: the mirror reads again before every read instead. When the store reports a write as not applied, the mirror takes what the store holds at that place and runs the pump. With IndexedDB's late answers and other tabs' changes, slice 2 has to merge them into the mirror.

#### What slice 2 must handle

From the second review of slice 1 (#2604, merged as it was). Neither can happen on localStorage as built; both are slice 2's.

- **A new entry that takes a freed place can be refused and never stored.** A new entry in a place another entry left is a `put` whose `expect` is the unrelated entry that was removed (`shared/outbox-store.js:112-121`), and `enqueue` ignores `lost` (`shared/offline-queue.js:1089`). With a real compare-and-set (IndexedDB) a new mark could lose that compare and never be stored. A refused claim also runs the pump again every tick (`shared/offline-queue.js:98-102`).
- **A cached old page without the two new script tags.** `offline-queue.js` throws at `:98` and `v2Queue` is never set. What waits in storage is untouched and goes on the next good load, but on that page saves go straight to the server with no retry, and one that names an unsaved record is dropped with a console warning (`shared/data.js:4884-4888`, the end of `_writeRpc`). The window is narrow (`sw.js:453-458`).

From the change that hands each list save to the outbox when it is made:

- **A list's saves are in the outbox before the call returns** (`shared/data-list-saves.js`, `docs/status/list-saves-handed-over.md`). On localStorage "in the outbox" is "in storage". On IndexedDB the mirror has the entry when `enqueue` returns and the store has it only when its transaction commits, so a tab closed in between loses it. Slice 2 says how short that gap is and tests a page closed right after a save. The same change puts one entry in the outbox for each edit made offline, where edits after the first used to wait in memory; the cap of 500 is reached sooner.

### What slice 2 found: who reads the outbox at start-up, and why each waits

From the independent review of slice 2 (#2680). IndexedDB answers a few milliseconds after the page starts, so until `v2Queue.ready()` the outbox reads as empty. The store opens as early as a page can: `shared/outbox-store.js` loads right after `build-flags.js` and opens it as it loads, and `offline-queue.js`, near the end of the page, takes it. So the open and the first read run beside the page's other files, and a page that does wait for them waits only for what is left. An IndexedDB that answers neither the open nor the first read within `OutboxIdb.LIMIT_MS` (4 s) leaves the page on localStorage (`stats().unread`), as one that will not open does; what IndexedDB holds is the next page's.

Each caller of the outbox's reads (`has`, `queued`, `queuedEach`, `stats`, `deadLetter`) and of the changes that read first (`rewrite`, `dropBlockedOn`, `remove`, `releaseDiscarded`), and why it cannot run before `ready`:

- **`initData`** (`shared/data.js`) waits for `ready` before every class load. Everything below that draws a page or decides from a class load comes after it: `_initClassData`'s choice to keep the device's copy while saves wait (`_hasUnsentWrites`), `_bundleToCache`'s unsent changes laid over the server's copy (`_unsentCourseChangesByClass`, `_oldSettingsSaveWaits` in `data-class-bundle.js`), and every page's draw (`_workQueued` and `_workQueuedReader` in `data-student-work.js`, `_queuedCardWrites` in `data-student-cards.js`, `_resRemovalQueued` in `data-resources.js`, the bulletin readers `_bltLandedKeys`, `_bltDeleting`, `_bltOutboxHas` and `bulletinCanTakeBack`, `_quizQueued` and `_quizDeadFor` in `data-quizzes.js`, `_waitingForOtherWrites` in `data-categories.js`, `_measure` in `overwrite-count.js`). The router and the phone shell call `initAllCourses` and then `initData` before drawing anything. Read before it, a class would be drawn without its unsent saves, or the server's copy taken over them. The test: `e2e/outbox-idb.spec.js`, "a page whose outbox loads late".
- **`initAllCourses`** (`shared/data-landing.js`) does not wait: the session check, the saved class list and the server's class list go on meanwhile. Its three readers run once the outbox has loaded (`v2Queue.whenLoaded`): `_prunePendingCreates` through `_outbox()` (it forgets a create's record whose entry it cannot find, and the saves behind that create would never get the server's id), `dropHeldStudentDeletes` (it drops an old Undo-held delete it can find), and `_releaseDiscardsByClassList` from `_takeBootstrap` (it ends a discarded save's red dot from the failed list). The same browser test fails if any of them reads before the load.
- **Refreshes**: `_waitForQuietCourse` (`data.js`) awaits `caughtUp()`, which waits for `ready`, before it asks `_hasUnsentWrites`; the other readers of `_hasUnsentWrites` (`data-server-rows.js`, `data-draft-returned.js`, and `_evictOldestSavedCopy` in `data-class-bundle.js`, which never removes a saved copy while saves wait) run on a refresh or a class copy's save, after a class has loaded.
- **Sending**: `flush()` waits for `ready`; `claim()` waits for the load (`_onLoaded` claims). Nothing is sent, so no answer comes back to re-key: `_rewriteQueuedIds`, `_onRestoreLanded`, `releaseRubricSaves`, `readBack` and `_readBackOwed` run on a send's answer, and `_dismissOverriddenScoreWrites`, `_dismissOverriddenStatusWrites`, `_bltSweepDead`, `_bltDismissDead` and the phone's `_dismissDeleteRefusal` and `_adoptDeleteRefusals` on a failure the outbox reports.
- **Saves made on a drawn page**: `_createQueued`, `_savedId` and `_createRecFor` (`data-map-helpers.js`), `_dropWaitingOn`, `_cancelPendingCreateOrResolve` (`data-roster.js`), `takeBackBulletin`, `_bltQueuedTakeBack`, `_bltForgetPages`, `_bltSweepOrphans`, `quizDropUnsent`, `_teacherWorkForget` and `_classReadFromServer`'s `markReloaded`: each follows a teacher's action or a class load, after `initData`.
- **Sign Out's count** (`_unsentQueueCount`, `shared/supabase.js`) awaits `ready` before it counts what waits.
- **What shows the count**: the sync dot (`getSyncDotState`), `_getQueueStats` (`teacher/ui.js`) and `cmOpenDemoMode` read `stats()` when drawn; the load tells every listener (`update`), so the dot is drawn again with what loaded. `_autoUpdateOutboxBusy` (`shared/auto-update.js`) counts a page whose outbox has not loaded as busy, so an update never reloads over saves it cannot see.
- **The old outbox beside it.** `has`, `queued`, `queuedEach` and `stats` also count the old localStorage outbox's entries while a tab of an older build, or a page on localStorage, holds its lock (read only; never sent from here). Without that, the release evening's new tab forgot the old tab's creates' records.

## Risks

- **A release taken back after slice 2.** The old build does not read IndexedDB, so saves waiting there wait until a build that reads it ships again. They are not lost. Release slice 2 alone, on an evening, and fix forward.
- **Start-up reads before `ready`.** A caller missed would see an empty outbox and could reload a class over unsent marks. Held by the caller list in "What slice 2 found" and `e2e/outbox-idb.spec.js`, "a page whose outbox loads late", which loads a class with saves waiting in IndexedDB.
- **A tab lags another by a few milliseconds** (the message, then the read). The store decides every write, so a lagging mirror can lose a compare-and-set but cannot damage the queue.
- **Speed.** Reads are from memory, faster than today's parse of the whole value. One transaction for each change. Watch `e2e-perf` on the pull request.

## Out of scope

The saved class copies moving to IndexedDB (D5's other half). The id map. A version on each score. The stale-tab fault (`docs/plans/stale-tab-plan.md`).
