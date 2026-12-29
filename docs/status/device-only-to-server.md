# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that lived only on a device goes to the server; a device keeps only a copy, and works offline as before (Colin, Dec 15 2026: "move all of it"). Built and released: the daily count (#2724), idempotency keys on seven saves (M1, M1b), and steps 1 to 5c (#2753, #2760; migrations 2026121601 to 2026121608 applied Dec 16).

**Since December 29 2026 the live screens save through the new data layer** (`layer/README.md`), where what a teacher makes is sent as a change to the new tables. Of what is below, Undo Last Marking is still kept on the device, and the backup gap still stands. The rest names the old data layer and the old tables, and has not been worked out again for the new ones.

## The Rules Every Slice Follows

1. Everything a teacher made goes up. Only queues of unsent work, locks and marks with no teacher content, view settings and Demo Mode stay on the device (`shared/storage-kinds.ts` lists them).
2. Offline first: a change goes into the outbox as a call to an RPC that takes `p_idempotency_key`; a class load lays waiting changes over what the server sent.
3. A device sends what only it holds once, at its next class load, and notes it in `fv-sent-up:<class>:<part>`. It never overwrites a newer server value.
4. Demo Mode keeps every item on the device, under the same keys.
5. Each slice proves: edit offline, reload offline and the edit is there, reconnect and the server has it, a second device shows it, an old device sends its value once, a wiped device draws the same screen.

## Not Built

**Undo Last Marking (item F, migration M4).** What the last Mark Row and the last Mark Blank Cells Missing or Excused changed, so Undo can put it back (`gb_filled …` in localStorage; `door/fill.ts`). Undo puts back only a cell still showing what the marking set, so an Undo from another device cannot take back a later change.

- **Goes to:** a new table `marking_undo (course_id, scope text check (scope in ('row', 'column')), target_id uuid, changes jsonb, made_at, primary key (course_id, scope, target_id))`, RLS `fv_owns_course`, with `set_marking_undo` (a null `p_changes` clears it) and `list_marking_undo`. One row per student or piece; the later marking wins.
- **Colin's review:** Missing and Excused change grades, so Undo from a second device changes them.

**Gaps from the built steps:**

- Restoring a backup the old app made still turns an IE with no deadline back to Letter Grade (`shared/backup-restore.ts`).
- The daily count's A3 (`shared/device-only-held.ts`) still counts saved IE choices.
- A student withdrawn before their create reached the server is sent if they hold any work (`shared/withdrawn-never-sent.ts`, #2761), but the daily count of such entries ("W") and the `fv-sent-up:<class>:withdrawn` note are not built.

**Slice 12, what this lets go.** From 30 days after the last slice's release, once the daily counts have been zero for 30 days. No migration.

- The load-time sends: the term rating send and the class settings send-up (`sendUp`, `_courseRowNeverUpdated`) in `shared/data-class-bundle.ts`, `_sendUpCurriculumTags`, the report layout kept when the server's is empty, and the first-send code of steps 1 to 5 with its `fv-sent-up:` notes.
- `noSendUp`, with `_discardWrite`'s use of it (`shared/data-config-settings.ts`).
- Every `has` note in `shared/storage-kinds.ts`, and with them the split between plain copies and copies that carry device-only data (`PLAIN_CLASS_COPIES`).
- The self-assessments and goal dates set aside in step 1 (`gb-core-self-held-`, `gb-goal-dates-held-`).
- Part 3 of `docs/plans/class-copies-indexeddb-plan.md` follows.
