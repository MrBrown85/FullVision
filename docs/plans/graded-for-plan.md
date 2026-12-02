# Group work graded two ways: the group's rows and each student's rows

Plan for one rubric (or one set of competencies) on a pair or group piece where some rows are marked once for the group and others are marked for each student. Written Dec 2 2026.

## Why

Colin, Dec 2 2026, setting a History 12 jigsaw: "it should have an advanced rubric with two criterion- notes/highlights, and the simulation. the notes/highlights i'll grade individually, and the simulation i'll grade as a group." Then: "it's a common use-case for teachers. group projects where each student gets assessed individually, but also the group gets a grade that applies to everyone. i believe we have something simliar to this functionality already, but not divided amount a single assessment type." After the options and a stress test: "Yes, build it".

The similar thing that exists: Grade Separately takes a whole student out of the group's grade, and "A Line for <Name> Alone" (`rubric_score.own_comment`, cached `critOwn`) is a comment for one member on one criterion. This plan is the same idea for the level.

## What exists (read on main, Dec 2 2026)

- Every student has their own score rows for every row of a piece. The "group grade" is a copy made on the teacher's device: a grade write for a linked member goes through `_groupWrite` in `shared/data.js`, and `_syncGroupFrom` then copies that member's whole grade on the piece to the other linked members who are not Missing or Excused. `_groupGradeKey` compares two members' whole grades; a member whose grade differs from both the source's old and new grade is moved to Graded Separately rather than written over. `_copyGroupGradeTo` (Back to Group Grade, a Missing or Excused mark cleared; not the moment a student joins a group) and `groupGradeAside` (the grade kept when every member is Missing or Excused) also carry the whole grade.
- Group settings are `assessment.collab_mode` and `assessment.collab_config` (jsonb: `pairs`, `groups`, `excludedStudents`, `groupCount`, `gradedSeparately`, `groupGradeAside`), built by `_collabConfigFromAssessment` in `shared/data-assessments.js` and saved by `save_collab`.
- `shared/calc.js` leaves an unscored criterion out of a rubric piece's overall (`getRubricAssessmentScore`). Nothing in this plan changes grade math.
- A device left open reloads itself at the next safe moment after a deploy (`shared/auto-update.js`).
- Group work is always shared: any member can send, each send is tied to the student who sent it (Colin, Dec 1 and 2; `docs/plans/student-work-card-plan.md`). This plan adds no hand-in setting.

## Words

A **row** is what the teacher marks as one line on the piece: a rubric criterion on a rubric piece, a competency on a piece scored by competency. A points piece has one number and no rows; nothing here applies to it.

On a pair or group piece each row is graded for **The Group** (the default, and how every existing piece behaves) or for **Each Student**. Wording on screens is not settled; it waits on the board.

A member can also be **apart on one row**: still in the group, marked on their own for that row only.

## Where it is stored

Two new keys in `assessment.collab_config`, saved with the piece's other group settings. No migration: the keys ride in the jsonb. G1 checks that `save_collab`, the `assessment_team_guard` trigger, `_team_sync` and `change_groups` keep keys they do not know; if any of them drops one, stop and report before building further.

- `eachStudent`: a list of row ids graded for each student.
- `apart`: an object, student id to a list of row ids that student is apart on.

Ids that are no longer rows of the piece, and students no longer in a group, are ignored on read and dropped on the next save. On an Individual piece both keys are ignored.

## The rules

Everything below applies only to linked members (in a pair or group, not Graded Separately), as today.

1. **The copy carries only the group's rows.** A grade write for member S copies to each linked peer P only the rows that are the group's, that S is not apart on, and that P is not apart on. P's own rows (Each Student rows, and rows P is apart on) keep their level, plus or minus, comment and Went Beyond. A rubric check that belongs to a row follows that row's rule. The piece's overall comment is the group's, as today.
2. **The comparison looks only at the group's rows.** A member whose Each Student rows differ from the others is not moved to Graded Separately. "Has nothing on the piece" for this purpose means nothing on the group's rows.
3. **Copy to one member** (Back to Group Grade, a late joiner, a Missing or Excused mark cleared) and **the grade set aside** carry only the group's rows. The member's own rows are untouched.
4. **Missing and Excused stay whole-piece.** On a member's own rows they do exactly what they do to a student's rows on an Individual piece.
5. **Setting a row to Each Student** changes no score. Any `apart` entries for that row are dropped.
6. **Setting a row back to The Group writes over nothing.** In each group: if the linked members who hold a mark on that row all hold the same one, it is the group's, and linked members with nothing on that row take it. If their marks differ, every member holding a mark on that row becomes apart on it, and members with nothing stay with the group.
7. **Taking a member apart on a row** changes no score. **Putting them back** gives them the group's value for that row when a linked member not apart on it holds one; with none, they keep what they have. Putting back can move a grade, so the screen that offers it asks first and offers Undo (Colin, Nov 16: a teacher action that moves grades asks first and offers Undo). The data layer gives the screen a read-only "what would move" answer for rules 6 and 7.
8. **Grade Separately is unchanged**, in behaviour and in storage.
9. **Nothing in `shared/calc.js` changes.** A student with a row left blank (away for the simulation) is graded on the rows they have, by the rule already there.

## Situations it must pass

Each is a test in G1.

| Situation                                                 | Expected                                                                                                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mark the group's row for one member                       | Copied to linked peers; their Each Student rows untouched                                                                                                                       |
| Mark an Each Student row for one member                   | Nobody else changes; nobody moves to Graded Separately                                                                                                                          |
| Member away for the group's part                          | Taken apart on that row and left blank; their overall comes from their other rows                                                                                               |
| Member Missing or Excused                                 | No grade while the status is on; cleared status brings back the group's rows only                                                                                               |
| Every member Missing                                      | The grade set aside holds only the group's rows                                                                                                                                 |
| A student joins the group after grading                   | Nothing is copied when they join. With nothing, they take the group's rows at the next group write; with marks of their own on the group's rows, they move to Graded Separately |
| Back to Group Grade for a student graded separately       | Replaces only the group's rows                                                                                                                                                  |
| Each Student marks entered before the groups exist        | Forming the groups moves nobody to Graded Separately                                                                                                                            |
| Row switched The Group to Each Student after marking      | No score changes                                                                                                                                                                |
| Row switched back with equal marks                        | It is the group's; blank members take it                                                                                                                                        |
| Row switched back with different marks                    | Members holding a mark go apart on it; nothing is written over                                                                                                                  |
| Every row Each Student                                    | A group piece where no mark is copied                                                                                                                                           |
| No row Each Student, nobody apart                         | Byte-for-byte today's behaviour (the existing group tests pass unchanged)                                                                                                       |
| Piece scored by competency, no rubric                     | The same rules by competency                                                                                                                                                    |
| Points piece                                              | Keys ignored                                                                                                                                                                    |
| Criterion removed from the rubric                         | Its id is ignored and dropped on the next save                                                                                                                                  |
| Piece copied in the class and to another class            | The settings go with it, with ids mapped where the copy makes new ones                                                                                                          |
| Demo Mode, offline outbox, backup and restore, Export All | The two keys are kept                                                                                                                                                           |

## Slices

| Slice | What                                                                                                                                                                                                                             | Needs                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| G1    | The rules in the data layer, the two keys saved and loaded, the data functions for rules 5 to 7 with their "what would move" answers, tests. No screen sets the keys.                                                            | Nothing. Ships first, in its own release. |
| G2    | The setting on the assessment form beside each row, when the piece is Pair or Group.                                                                                                                                             | The board, approved.                      |
| G3    | The desktop grader: the group's rows once, Each Student rows as a grid (members down, levels across) with each member's own pages beside their row, apart on a row and back.                                                     | The board, approved.                      |
| G4    | The phone grader, the same.                                                                                                                                                                                                      | The board, approved.                      |
| G5    | The student page says whose each row is ("Your Group" / "You"; wording waits on the board). A student never sees a group-mate's own rows (already true: each reads their own rows).                                              | The board, approved.                      |
| G6    | A rubric keeps its rows' settings as a default. A piece takes a copy when the rubric is attached; editing the rubric later never changes a piece. May need a column on the rubric's criteria: a migration, shown to Colin first. | G2.                                       |
| G7    | Help article and pictures.                                                                                                                                                                                                       | G2 to G5 released.                        |

## Release order

Two releases, on Colin's word each time. The first carries G1 alone: code that honours the keys, with no way to set them. The second carries the screens. A device still running code from before G1 would copy every row and could drop the keys when it saves groups; shipping G1 first, with `shared/auto-update.js` reloading open tabs, means no such device meets a piece that uses the keys.

## Not in this plan

- The server making the copy. Demo Mode and offline grading need the copy on the device anyway, the rule would then live in two languages, and the server cannot tell an old device's copy from the teacher marking one student on purpose. Reopen if two devices grading one group at once becomes a real report.
- A hand-in setting ("for the group" or "mine"). Colin's Dec 2 call stands: any member can send and it is not a setting.

## Not checked yet

- ~~How three separate sends from one group show in the grader, and whether one member's late send marks the whole group Late.~~ Checked in G3 (Dec 2): each send is stored per student, with its own day; Late is per student (their own send's day, or their status set by hand), so one member's late send does not mark the group Late. On a piece whose rows split, the grader shows the chosen member's own send; a member with none while someone in the group has sent reads "Not In", never Late. `docs/status/graded-for-g3.md`.
