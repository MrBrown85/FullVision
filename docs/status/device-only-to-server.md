# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that today lives only on a device goes to the server, so a device keeps only a copy of the server's values (Colin, Dec 15: "move all of it"). It works offline as today: changes wait in the outbox and are sent when the connection returns. Plan: `docs/plans/device-only-to-server-plan.md`.

Planned, not built: twelve slices and eight migrations. Each migration is shown to Colin and applied only on his OK. Slices 8 to 11 (Undo Last Marking, term ratings, Quiz Confirm's record, categories offline) need his review before they merge.
