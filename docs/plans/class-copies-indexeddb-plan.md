# The Saved Class Copies in IndexedDB

Decided 2026-12-14 (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`). Status: `docs/status/class-copies-in-indexeddb.md`.

Built and released: part 1, the doorway `shared/class-copies.js` (#2719, #2720); slice A, every wipe deletes `fv-class-copies` (#2765); slice B, the cache (#2767), switched on as `classCopiesIdb` (#2768, #2771). The full design, with its test list, is in git history.

## The shape, in short

The IndexedDB copy is a cache: a copy that is wrong, missing or unreadable is thrown away and the class is downloaded again. The 14 parts a class download writes (`CACHED_CLASS_COPIES`) live in IndexedDB; `bundle-meta` stays in localStorage and names the class's `store`. A download is begin, then commit (all 14 parts and the stamp in one transaction) or abort. A copy is usable only if the stamp matches `store` and every part parses. The `has` parts (copies that carry something the server lacks) stay in localStorage until slice 12 of `docs/plans/device-only-to-server-plan.md`.

## Left: part 3

30 days after the cache's release, and after slice 12 of the device-only move:

- Remove the localStorage backend for the 14 parts, and sweep the old keys once.
- Slice 12's removal of the `has` notes then lets the other parts join the list, each in a pull request of its own.

## Risks

- A reader that runs before `ClassCopies.ready(cid)`: held by the throw in tests and the reader list.
- A cached part read from its old key by code outside the doorway: held by `tests/storage-kinds.test.js`.
- The cached list changing at slice 12: older stamps become unusable, so those classes download again once.
