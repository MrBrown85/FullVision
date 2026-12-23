# The Student Work Card on the Assessment Form

Built and released: slices D1, F1, F2, F3, P1 and P2 (#2213, #2222); migration `2026120205_work_kinds.sql` is applied. What each tick allows is in `shared/data-work-kinds.ts` (`WorkKinds.of`) and on the server in `public._work_takes`. Maximum Length warns and never stops (`docs/decisions/2026-12-02-recording-length-warns.md`).

Not built: slice D2, the server refusing a file sent as it is and a Word file's original when Text Editor is off (`student_submit.file_start` and `original_start` answer `kind_off` when `takes_writing` is false). One migration. It waited for P1, which is released.

Waits on Colin: whether Students Make Their Own Groups shows on a piece that takes no work (today only when Student Work is Yes).
