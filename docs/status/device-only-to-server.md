# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that today lives only on a device goes to the server, so a device keeps only a copy of the server's values (Colin, Dec 15: "move all of it"). It works offline as today: changes wait in the outbox and are sent when the connection returns. Plan: `docs/plans/device-only-to-server-plan.md`.

Slice 1 is merged (#2724), not yet released: once a day a signed-in device reports to Sentry how much of each item it holds and how often each load-time send fired since its last report, kinds, counts and sizes only (`shared/device-only-count.js`).

Slice 2 is merged, and its two migrations were applied on Dec 15 on Colin's OK: M1 (`migrations/2026121501_idempotency_keys_seven.sql`) gives seven save functions an idempotency key, and M1b (`migrations/2026121502_idempotency_keys_keep_30_days.sql`) keeps every key 30 days, not 24 hours. The seven are in `FV_IDEMPOTENT_RPCS`.

Step 1 of the move is built, not released, and its migration is not applied: M9 (`migrations/2026121601_newer_change_wins.sql`), shown to Colin first. When two devices change the same goal, reflection, self-assessment or report layout, the newer change wins whichever device connects last; a term rating settles part by part, so a comment typed on one device and a work habit ticked on another both stay. What a teacher types for a student added offline, or in a class still being made, now follows the student to the server. Self-assessments and goal dates come with every class load. A report layout only one device has is sent once. Nothing is deleted from a device: what a device holds that the server lacks is set aside and counted (`shared/student-records-sync.js`, `shared/change-age.js`). Apply M9 before releasing this.

The rest is planned, not built: ten slices and seven migrations. Each migration is shown to Colin and applied only on his OK. Slices 8 to 11 (Undo Last Marking, term ratings, Quiz Confirm's record, categories offline) need his review before they merge.
