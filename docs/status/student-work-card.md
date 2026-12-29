# The Student Work Card on the Assessment Form

Built and released: slices D1, F1, F2, F3, P1 and P2 (#2213, #2222); migration `2026120205_work_kinds.sql` is applied. What each tick allows is the assessment's `takes`; the server checks it in `database/functions/student-send.sql` (`fv.is_kind_off`), which refuses photos, a PDF's pages, a Word file's pages and typed work the piece doesn't take. Maximum Length warns and never stops (`docs/decisions/2026-12-02-recording-length-warns.md`).

Not built: the rest of slice D2, the server answering `kind_off` for a file sent as it is when Text Editor is off (`student_submit.file_start` in `database/functions/student-document.sql`). A Word file's original is covered: it is taken only for writing already sent, and that is refused.

Waits on Colin: whether Students Make Their Own Groups shows on a piece that takes no work (today only when Student Work is Yes).
