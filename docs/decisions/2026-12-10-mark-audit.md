# The History of Rubric Levels, Competency Levels and Ticks (2026-12-10)

Colin, Dec 10 2026, asked whether to draft the audit of the marks the grade audit (2026121004) left out: "Yes, draft them". Built as `migrations/2026121005_mark_audit.sql` (not applied until he says so).

1. **What is recorded.** Every change to a rubric level (`rubric_score`), a competency level (`tag_score`) or a checklist tick (`rubric_check_score`), whoever makes it and however (a save, a clear, a restore, a straight write): the student, the piece, the criterion, competency or checkbox, the old and new level with its + or −, the teacher who made it (none for a job) and when. A tick is recorded as on or off. A comment alone is not a change.
2. **Moves are recorded.** A mark moved to another criterion, competency, checkbox or student (`move_rubric_scores`, or a straight write) is two rows at one time: the old place cleared and the new one set.
3. **A cleared mark keeps its history.** Unlike a score's history, which goes with the score, the history of a cleared level or tick, and of one lost when its criterion, competency or piece is removed, stays.
4. **When it goes.** After 2 years (`fv_retention_cleanup`, as the score and term rating history), or sooner with its class, or with its student when the student is permanently deleted. A piece deleted for good keeps its history for the 2 years (Colin, Dec 10, `docs/plans/recently-deleted-plan.md`, "Colin's Answers", 5): each mark it held is recorded as removed, and its teacher can still read it.
5. **It starts at the apply.** Nothing is recorded for the marks already saved until they next change.
6. **The database writes it.** One table, `mark_audit`, written only by triggers; a teacher may read their own classes' rows and no one may write one. The app shows none of it yet.

Not changed: what a teacher sees; Demo Mode; `score_audit` and `term_rating_audit` and what they record; the privacy page (its wording, proposed in the pull request, waits for the apply). Not recorded: the term rating's lists (a comment's tags and mentions, not grades).
