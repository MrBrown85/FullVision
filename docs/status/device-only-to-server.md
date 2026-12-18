# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that lived only on a device goes to the server; a device keeps only a copy, and works offline as before (Colin, Dec 15 2026: "move all of it"). Plan: `docs/plans/device-only-to-server-plan.md`.

- **Built and released:** the daily count (#2724), idempotency keys on seven saves (M1, M1b), and steps 1 to 5c (#2753, #2760; migrations 2026121601 to 2026121608 applied Dec 16).
- **Not built:**
  - Undo Last Marking (plan F, migration M4). Missing and Excused change grades, so it needs Colin's review.
  - Restoring a backup still turns an IE with no deadline back to Letter Grade (`shared/backup-restore.js`).
  - The daily count's A3 (`shared/device-only-held.js`) still counts saved IE choices.
  - Slice 12, what this lets go: from 30 days after the last slice is released, once the daily counts have been zero for 30 days.
