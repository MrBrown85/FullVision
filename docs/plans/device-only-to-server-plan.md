# Teacher Data Kept Only on a Device Goes to the Server

Decided 2026-12-15 (Colin: "move all of it"). Status: `docs/status/device-only-to-server.md`. Follow it as written; if the code disagrees, stop and say so.

Built and released: slice 1, the daily count (#2724); slice 2, idempotency keys on seven saves (M1, M1b); steps 1 to 5c (#2753, #2760), with migrations 2026121601 to 2026121608 applied Dec 16. Term ratings, report layouts, a student's records made offline, No School days, Suggested for Your Bank, what Quiz Confirm wrote, categories and class settings now live on the server. Three dead leftovers (the old disposition ratings, the shape-change backups, the old per-class starters) are removed from devices, not sent (`shared/dead-leftovers.js`). The full plan, with every item's history, is in git.

## The rules every slice follows

1. Everything a teacher made goes up. Only queues of unsent work, locks and marks with no teacher content, view settings and Demo Mode stay on the device (`shared/storage-kinds.js` lists them).
2. Offline first: a change goes into the outbox as a call to an RPC that takes `p_idempotency_key`; a class load lays waiting changes over what the server sent. Problems show only on the sync dot.
3. A device sends what only it holds once, at its next class load, and notes it in `fv-sent-up:<class>:<part>`. It never overwrites a newer server value.
4. New tables: RLS through `fv_owns_course` or `fv_owns_enrollment`, the `same_teacher` and `course_sync_cursor` triggers, `public` functions granted to `authenticated` only and idempotent (CLAUDE.md rule 7).
5. Each migration follows `docs/migrations.md`, is shown to Colin and is applied only on his OK. The app change that calls it merges after it is live.
6. `shared/calc.js` is not touched. A slice that changes which value a grade is worked from needs Colin's review.
7. Demo Mode keeps every item on the device, under the same keys.
8. Each slice proves: edit offline, reload offline and the edit is there, reconnect and the server has it, a second device shows it, an old device sends its value once, a wiped device draws the same screen.

## Left

### Undo Last Marking (item F, migration M4)

What the last Mark Row and the last Mark Blank Cells Missing or Excused changed, so Undo can put it back (`gb_rowStatus_<class>_<student>`, `gb_bulkStatus_<class>_<piece>`; `teacher/gradebook-student-menu.js`, `teacher/page-gradebook.js`). On the device only today. Undo puts back only a cell still showing what the marking set, so an Undo from another device cannot take back a later change.

- **Goes to:** a new table `marking_undo (course_id, scope text check (scope in ('row', 'column')), target_id uuid, changes jsonb, made_at, primary key (course_id, scope, target_id))`, RLS `fv_owns_course`.
- **Functions:** `set_marking_undo` (a null `p_changes` clears it) and `list_marking_undo`, each write with a key.
- **Two devices:** one row per student or piece; the later marking wins, as on one device today.
- **Colin's review (rule 2):** Missing and Excused change grades, so Undo from a second device changes them.

### Gaps from the built steps

- Restoring a backup still turns an IE with no deadline back to Letter Grade (`shared/backup-restore.js`).
- The daily count's A3 (`shared/device-only-held.js`) still counts saved IE choices.

### Slice 12: what this lets go

From 30 days after the last slice is released, once slice 1's daily counts have been zero for 30 days. No migration.

- The load-time sends: the term rating send and the class settings send-up (`sendUp`, `_courseRowNeverUpdated`) in `shared/data-class-bundle.js`, `_sendUpCurriculumTags`, the report layout kept when the server's is empty, and the first-send code of steps 1 to 5 with its `fv-sent-up:` notes.
- `noSendUp`, with `_discardWrite`'s use of it (`shared/data-config-settings.js`).
- Every `has` note in `shared/storage-kinds.js`, and with them the split between plain copies and copies that carry device-only data (`PLAIN_CLASS_COPIES`). Storage-full and the 14-day purge may then remove any copy of a class with nothing waiting.
- The self-assessments and goal dates set aside in step 1 (`gb-core-self-held-`, `gb-goal-dates-held-`).
- Part 3 of `docs/plans/class-copies-indexeddb-plan.md` follows.

## Risks

- A first send that wins over newer work: rule 3, and each slice's proof includes an old device meeting a newer server value.
- A send that never ends: each part's first send is noted as done; the daily count shows any that keep firing.
