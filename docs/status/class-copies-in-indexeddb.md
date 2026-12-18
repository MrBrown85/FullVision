# The Saved Class Copies in IndexedDB

A class's saved copy moves out of localStorage, which holds 5 MB for the whole site (`docs/decisions/2026-12-14-class-copies-in-indexeddb.md`, plan `docs/plans/class-copies-indexeddb-plan.md`).

- **Built and released:** part 1, every copy through `shared/class-copies.js` (#2719, #2720); slice A, every wipe deletes `fv-class-copies` (#2765); slice B, the 14 cached parts in IndexedDB (#2767), switched on (`classCopiesIdb`, #2768) with review fixes (#2771).
- **Not built:** part 3, 30 days after the cache's release and after slice 12 of `docs/plans/device-only-to-server-plan.md`: remove the localStorage backend for the 14 parts and sweep the old keys once.
