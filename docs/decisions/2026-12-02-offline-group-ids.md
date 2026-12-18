# A Student Made Offline Waits in Their Pair or Group Save (2026-12-02)

A group save must never carry a local id (CLAUDE.md rule 6).

1. The outbox makes `save_collab` wait for a student's create, then swaps in the server id.
2. When the student lands, every piece on the device takes the server id; nothing is sent.
3. Member order is kept.
4. A student keyed in `apart` uses this mechanism.
5. A student whose create fails dead-letters the waiting save, shown only on the sync dot.
6. The next save leaves that student out.
7. `change_groups` waits the same way.
8. A row re-key from another tab saves nothing there. Open: a stale outbox tab can send an old row id.
