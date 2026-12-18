# The Outbox in IndexedDB

Unsent saves live in IndexedDB, one record each (`docs/decisions/2026-12-10-outbox-in-indexeddb.md`, plan `docs/plans/outbox-indexeddb-plan.md`).

- **Built and released:** slice 1, the storage seam (#2604), and slice 2, IndexedDB itself (#2680, released in #2691 on Dec 13 2026). The `outboxIdb` build switch is on; a device can turn it off.
- **Not built:** slice 3, from 2027-01-12 (30 days after slice 2's release): remove the old localStorage value's import and the old names.
- **For Colin:** a page that cannot read `fv-outbox` shows the server's values. A teacher who sees a mark missing may type it again, and the next page that reads IndexedDB then sends the older mark over it (one-cell score writes overwrite by student and assessment). Accepted for now; say if it should change.
