# Teacher Data Kept Only on a Device Goes to the Server

Every piece of teacher data that today lives only on a device goes to the server, so a device keeps only a copy of the server's values (Colin, Dec 15: "move all of it"). It works offline as today: changes wait in the outbox and are sent when the connection returns. Plan: `docs/plans/device-only-to-server-plan.md`.

**Where it stands (Dec 17 2026):** every step below is built and released. Migrations 2026121601 to 2026121608 were applied to `gradebook-prod` on Dec 16 on Colin's OK, and release #2761 shipped the code that uses them the same day (`docs/releases/2026-12-16-2761.md`). Left: Undo Last Marking, the gaps named under each step, and slice 12.

Slice 1, the daily count, is released: once a day a signed-in device reports to Sentry how much of each item it holds and how often each load-time send fired since its last report, kinds, counts and sizes only (`shared/device-only-count.js`, #2724).

Slice 2 is released, and its two migrations were applied on Dec 15: M1 (`migrations/2026121501_idempotency_keys_seven.sql`) gives seven save functions an idempotency key, and M1b (`migrations/2026121502_idempotency_keys_keep_30_days.sql`) keeps every key 30 days, not 24 hours. The seven are in `FV_IDEMPOTENT_RPCS`.

Step 1 is released (#2753), with M9 (`migrations/2026121601_newer_change_wins.sql`). When two devices change the same goal, reflection, self-assessment or report layout, the newer change wins whichever device connects last; a term rating settles part by part, so a comment typed on one device and a work habit ticked on another both stay. What a teacher types for a student added offline, or in a class still being made, follows the student to the server. Self-assessments and goal dates come with every class load. A report layout only one device has is sent once. What a device holds that the server lacks is set aside and counted, not deleted (`shared/student-records-sync.js`, `shared/change-age.js`).

Step 1b is released (#2760), with M10 (`migrations/2026121605_term_rating_ie_date_to_approve.sql`). Choosing IE for a student saves at once with no deadline, on every device, so the report preview and the gradebook's badge show IE from that moment. The switch shows IE waiting until a date is picked, and Approve and Next does nothing until then: the Required line says "Pick the deadline before you approve this comment." Choosing IE with no date on an approved comment takes the approval off. Not done: restoring a backup still turns an IE with no deadline back to Letter Grade (`shared/backup-restore.js`), and the daily count's A3 (`shared/device-only-held.js`) counts saved choices.

Step 2 is released (#2760), with M12 (`migrations/2026121602_no_school_day.sql`), M13 (`2026121603_quiz_written_mark.sql`) and M14 (`2026121604_bank_offer_and_review.sql`). No School days are shaded on every device and School Is On This Day works from any of them; what Quiz Confirm wrote is on the server, so a second Confirm on another device replaces the marks the first wrote and the teacher has not touched; Suggested for Your Bank shows the same sentences and answers everywhere, and Done is done everywhere. Each device sends what it already holds once, and nothing is removed from a device (`shared/data-no-school.js`, `shared/data-quiz-written.js`, `shared/data-bank-review.js`, `shared/server-copy.js`).

Step 3 is released (#2760), with M15 (`migrations/2026121607_categories_version.sql`) and M16 (`2026121608_class_settings_newer_wins.sql`). Save Categories works offline and goes up over the version the class last loaded; if another device changed the list first, the save is refused and the teacher sees what they typed beside the server's list. A class's settings settle setting by setting, the newer change winning.

Step 4a is released (#2760): three leftovers nothing reads are removed from the device only (`docs/status/device-only-step-4a.md`). It takes the place of plan slice 7: the backups before a change of shape are removed, not sent up.

Step 5b is released (#2760): a student withdrawn before reaching the server is sent with their work (`docs/status/withdrawn-never-sent.md`).

Step 5c is released (#2760), with M18 (`migrations/2026121606_student_note_newer_wins.sql`): a student's note is one piece of text, and the newer change wins across devices.

Not built:

- **Undo Last Marking** (plan F, slice 8, migration M4: `marking_undo`). Still on the device only. Missing and Excused change grades, so it needs Colin's review.
- **Slice 12, what this lets go** (the load-time sends, `noSendUp`, the `has` notes in `shared/storage-kinds.js`). From 30 days after the last slice is released, once slice 1's daily counts have been zero for 30 days. The self-assessments and goal dates set aside in step 1 (`gb-core-self-held-`, `gb-goal-dates-held-`) wait for the same counts.
