# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that today lives only on a device goes to the server, so a device keeps only a copy of the server's values (Colin, Dec 15: "move all of it"). It works offline as today: changes wait in the outbox and are sent when the connection returns. Plan: `docs/plans/device-only-to-server-plan.md`.

Slice 1 is in a pull request, not merged: once a day a signed-in device reports to Sentry how much of each item it holds and how often each load-time send fired since its last report, kinds, counts and sizes only (`shared/device-only-count.js`). The rest is planned, not built: eleven slices and eight migrations. Each migration is shown to Colin and applied only on his OK. Slices 8 to 11 (Undo Last Marking, term ratings, Quiz Confirm's record, categories offline) need his review before they merge.
