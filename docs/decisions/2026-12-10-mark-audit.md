# The History of Rubric Levels, Competency Levels and Ticks (2026-12-10)

Colin, Dec 10: "Yes, draft them".

1. **What is recorded.** Every change to a rubric level, competency level or tick, however made: the student, piece, criterion or competency, old and new level with its + or −, who (none for a job) and when. A comment alone is not a change.
2. **Moves are recorded**, as the old place cleared and the new one set.
3. **A cleared mark keeps its history**, as does one lost when its criterion, competency or piece is removed.
4. **When it goes.** After 2 years, or with its class or a permanently deleted student. A piece deleted for good keeps its history the 2 years.
5. **It starts at the apply.** Marks already saved are recorded when they next change.
6. **The database writes it.** Triggers only; teachers read their own classes' rows and no one writes one.

Accepted: rows written in one moment by several sessions can sort slightly out of order. Run the migration once; a second run can deadlock with saves.

**A deadlock on live that this does not cause** was found; fixed by `2026-12-11-marks-lock-class-first.md`.
