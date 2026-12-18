# The Student Work Card on the Assessment Form (2026-12-01)

Colin approved the board on Dec 1. Slices D1, F1, F2, F3, P1 and P2 are built and released (#2213, #2222); migration `2026120205_work_kinds.sql` is applied. What each tick allows is in `shared/data-work-kinds.js` (`WorkKinds.of`) and on the server in `public._work_takes`. Status: `docs/status/student-work-card.md`.

## Still to build

**D2.** The server refuses a file sent as it is and a Word file's original when Text Editor is off: `student_submit.file_start` and `original_start` answer `kind_off` when `takes_writing` is false. One migration; Colin sees the SQL first.

Why it waited: D1 held pages and writing to the ticks but took kept files and Word originals as before, because the old student page offered a Word file on every piece that takes writing. Refusing them before the page followed the ticks would have failed a send the page invited. P1 is now released, so D2 can go. It gates on `takes_writing` (Text Editor), not on Files, like the rest of the Word flow.

## Waiting on Colin

The groups switch on a piece that takes no work. Students make their own groups only from the send block, so the switch shows only when Student Work is Yes. He may want it always.
