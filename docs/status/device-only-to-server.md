# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that today lives only on a device goes to the server, so a device keeps only a copy of the server's values (Colin, Dec 15: "move all of it"). It works offline as today: changes wait in the outbox and are sent when the connection returns. Plan: `docs/plans/device-only-to-server-plan.md`.

Slice 1 is merged (#2724), not yet released: once a day a signed-in device reports to Sentry how much of each item it holds and how often each load-time send fired since its last report, kinds, counts and sizes only (`shared/device-only-count.js`).

Slice 2 is built, waiting for Colin's OK on its two migrations, neither applied: M1 (`migrations/2026121501_idempotency_keys_seven.sql`) gives seven save functions an idempotency key, and M1b (`migrations/2026121502_idempotency_keys_keep_30_days.sql`) keeps every key 30 days, not 24 hours. The app's half (the seven join `FV_IDEMPOTENT_RPCS`) is a second pull request that merges only after M1 is live.

The rest is planned, not built: ten slices and seven migrations. Each migration is shown to Colin and applied only on his OK. Slices 8 to 11 (Undo Last Marking, term ratings, Quiz Confirm's record, categories offline) need his review before they merge.
