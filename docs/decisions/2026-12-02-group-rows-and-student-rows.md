# Group Work Graded Two Ways: the Group's Rows and Each Student's Rows (2026-12-02)

Colin, Dec 2 2026, setting a History 12 jigsaw: "it should have an advanced rubric with two criterion- notes/highlights, and the simulation. the notes/highlights i'll grade individually, and the simulation i'll grade as a group." Then: "it's a common use-case for teachers. group projects where each student gets assessed individually, but also the group gets a grade that applies to everyone." After the options and a stress test: "Yes, build it". The plan is `docs/plans/graded-for-plan.md`.

A row is what the teacher marks as one line on a piece: a rubric criterion on rubric work, a competency on work scored by competency. Points and Complete/Incomplete work has one number and no rows.

1. On a pair or group piece each row is graded for The Group (the default, and how every existing piece behaves) or for Each Student. A member can also be apart on one row: still in the group, marked on their own for that row only. Both are kept in `assessment.collab_config` as `eachStudent` (row ids) and `apart` (student id to row ids). No migration. Ids that are no longer rows of the piece, and students no longer in a group, are ignored on read and dropped on the next save. On Individual work both are ignored.
2. A grade write for a linked member copies to each linked group-mate only the rows that are the group's, that the writer is not apart on, and that the group-mate is not apart on. A group-mate's own rows keep their level, + or −, comment and Went Beyond. A rubric checkbox follows its criterion's rule. The overall comment is the group's, as before.
3. Telling whether a member's grade is their own (the move to Graded Separately) looks only at the group's rows. "Has nothing on the piece" means nothing on the group's rows.
4. Back to Group Grade, a late joiner, a Missing or Excused mark taken off, and the grade set aside when every member is Missing or Excused all carry only the group's rows. A member's own rows are untouched.
5. Missing and Excused stay whole-piece. On a member's own rows they do exactly what they do to a student's rows on an Individual piece.
6. Setting a row to Each Student changes no score, and drops it from every member's apart list.
7. Setting a row back to The Group writes over nothing. In each group: if the linked members holding a mark on the row all hold the same one, it is the group's and members with nothing take it; if their marks differ, every member holding one goes apart on the row.
8. Taking a member apart on a row changes no score. Putting them back gives them the group's mark on that row when a linked member not apart on it holds one; with none, they keep theirs. A screen that offers it asks first and offers Undo (Colin, Nov 16: a teacher action that moves grades asks first). The data layer gives the screen a read-only answer saying what would move.
9. Grade Separately is unchanged. Nothing in `shared/calc.js` changes: a student with a row left blank is graded on the rows they have.

What it does not change: a piece with neither key, which is copied exactly as before; grade math; who may send work (any member, each send tied to its sender: Colin, Dec 1 and 2); the server, which never makes the copy. The screens that set the keys wait on a board Colin has not seen (G2 to G7 in the plan).
