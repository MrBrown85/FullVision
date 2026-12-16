# The Saved Class Copies in IndexedDB

Decided 2026-12-14 (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`). This is the method, the one the outbox's move used (`outbox-indexeddb-plan.md`). Follow it as written; if the code disagrees with it, stop and say so.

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

A copy can carry something the server does not have (the nine old `dims` in term ratings; the grading settings D5's plan says live in the browser). Slice 1 names each one. The move carries them over, and they are kept as long as they are today.

Those things are going to the server (`device-only-to-server-plan.md`, Dec 15). Until each slice there is built, this move carries them as said above.

## The shape

### One doorway: `shared/class-copies.js` (`ClassCopies`)

- It keeps the copies this page has read **in memory**, so `get`, `set`, `remove` and `has` answer at once. The data layer's reads stay as they are: synchronous.
- `ready(cid)` is a promise: that class's copy is in memory. Behind it is a store with two backends, as the outbox has. `set` changes memory at once and hands the store what changed.
- No other file reads or writes a copy's key. A test fails on one that does.

### The store: database `fv-class-copies`, version 1

- `part`: one record for each piece, key `[class, part, piece]`. Parts keyed by student (scores, statuses, term ratings and the like) have one record for each student. The others have one. So a changed level writes one student's scores, not the class's.
- `class`: one record for each class: owner, schema, version, dirty, savedAt, lastOpenedAt. It is today's `gb-bundle-meta`.
- **A download is one transaction**, its parts and its class record together. A copy is whole or it is not there. `_copyKeysUnsaved` is today's guard against half a copy (the IE 0% fault of Nov 18); keep it for the localStorage backend.
- **An older download never replaces a newer one.** The transaction compares versions. Two tabs can both have the class open.
- **The dirty mark is also written to localStorage at once**, `fv-copy-dirty:<class>`, before the edit. IndexedDB commits a few milliseconds late. A tab closed in between must not leave a copy that claims to match the server and lacks the edit. A copy with the mark is checked against the server in full, as a dirty one is today.

**localStorage backend:** today's values, behind the same doorway. Used in Demo Mode, where IndexedDB is missing or will not open, and when the build switch `classCopiesIdb` is off.

### Start-up

`initData` already waits for `v2Queue.ready()`. It waits for `ClassCopies.ready(cid)` beside it, before `_savedCopyUsable`, `_hasLocalCopy` or any draw. List every reader that can run before `initData` and say for each why it waits or need not. The open class's copy is read first; the others when they are loaded.

### Moving the old copies

- When a class is first asked for, and IndexedDB has no record of it, its localStorage copy is read and stored in one transaction.
- **The old values are removed only after that transaction commits**, and never while a save waits in the outbox. If IndexedDB already has the class, the old values are removed under the same two conditions.
- A tab of the old build can still write old values. Each start looks again.

### Sign-out and shared computers

The copies are student data. Every place that clears `gb-` keys clears this database too: sign-out (here and in another tab), an expired session, another teacher signing in (`_scopeLocalDataToTeacher`), leaving Demo Mode, a class deleted elsewhere, the 14-day purge. A record is read only for its owner. If another tab holds the database open, sign-out empties the stores before it deletes the database.

### Room

- `navigator.storage.persist()` is asked once, after sign-in. The answer changes nothing on screen.
- Once a day, a device whose localStorage passes 2.5 million characters, or whose IndexedDB use passes half of its quota, reports it to Sentry: sizes by kind, no class or student ids.
- A quota error from IndexedDB removes the copies opened longest ago, one at a time, until the write fits or none is left. Never the open class, never while saves wait or a refused save is held, and only the copies a load brings back whole (`PLAIN_CLASS_COPIES`, as `shared/saved-copy-cleanup.js` does since Dec 15 2026).

## Slices

One builder, one slice at a time; each is one pull request with an independent review.

1. **The doorway, no change in behaviour.** `shared/class-copies.js` with the localStorage backend only, the table of kinds, every read and write of a copy through it, `ready` resolving at once, the test that holds it. Existing tests pass untouched. Prove it with `scripts/differential-run.mjs` against `main`, as the outbox's slice 1 was. Auto-merge.
2. **IndexedDB.** The backend, start-up, the move, sign-out, the dot, room, the switch. Unit tests on the fake IndexedDB the outbox uses. Browser tests in Chromium and WebKit: copies past 5 MB, opened again after a reload with the dot green; localStorage filled to its limit and the dot green while moving between pages; an only-here value that cannot be kept and the dot red; offline start; old copies moved, and not moved while a save waits; two tabs; a tab closed right after a mark; sign-out leaving nothing; Demo Mode. Speed: `perf-ab`, start-up no more than 5% slower. **It removes values from teachers' devices, so Colin approves it before it merges** (CLAUDE.md rule 2).
3. **Later, 30 days after slice 2 is released.** Remove the move and the old names.

## Risks

- **A reader that runs before `ready`** sees no copy and could draw an empty class. Held by the reader list and a test whose database answers late.
- **A release taken back after slice 2.** The old build finds no copies and downloads each class. Slower once; nothing lost.
- **Offline on the evening of the release.** A class not opened since the release still has its old copy, and the move works offline.
- **Safari closes or loses a database** after the app has been in the background. The outbox's store already handles it; use the same handling.

## Out of scope

Which classes load at sign-in: with room for every class it is no longer a storage question, and it was built so Class Settings never shows an empty class. A smaller format for scores. A version on each score.
