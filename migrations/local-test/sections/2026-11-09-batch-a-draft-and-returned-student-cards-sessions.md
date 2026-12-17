# Batch A: Draft and Returned, student cards, sessions and the page (2026-11-09)

Four migrations, tested here only (no Supabase branch, never
`gradebook-prod`): `2026110901_score_rows_same_class.sql`,
`2026110902_grade_return.sql`, `2026110903_student_card.sql`,
`2026110904_student_sessions_page.sql`.

Three more files build what they need on top of the score paths:

- `batch-a-tables.sql`: two more tables from the live snapshot,
  `teacher_preference` and `dibels_score`
  (`python3 make-score-tables.py batch-a`). It held seven until S0-M4 was
  merged; the other five are in `bundle-tables.sql` (below), which now
  loads first.
- `batch-a-prelude.sql`: `update_course`, `import_json_restore`,
  `create_course`, `duplicate_course` and `duplicate_assessment`. No one
  migration holds any of them whole; each is the migration that last wrote
  it in full plus every later in-place patch, in order.
  `live-function-md5.txt` proves each result is the live function.
- `class-writers-prelude.sql`: the other 21 RPCs that write a class's
  tables, for `grade_return_race.py`: assessments (`create_`, `update_`,
  `delete_assessment`, `save_assessment_tags`), rubrics (`upsert_rubric`,
  `delete_rubric`), subjects, folders, sections and competencies (an
  `upsert_` and a `delete_` each, `remove_section`, `restore_section`) and
  students (`create_student_and_enroll`, `update_enrollment`,
  `withdraw_student`, `reenrol_student`, `delete_withdrawn_student`). Each is
  copied whole and unchanged from the migration that last defined it, or is
  the live definition itself where the repo has no copy of that. Five are
  the live definitions, as `pg_get_functiondef` printed them on 2026-11-09:
  `delete_rubric`, `save_assessment_tags` and `update_enrollment` (no
  migration; the April design file, `docs/backend-design/write-paths.sql` (removed; in git history),
  differs from live in a comment and white space) and `upsert_section` and
  `upsert_subject` (their only migration differs from live in white space).
  `delete_assessment` has no migration either; the April file's copy matches
  live. `grade_return_race.py` compares all 21 with `live-function-md5.txt`
  (the lines marked `class-writer`) on every run: **all 21 are the live
  functions.**

Two databases, one without the four migrations (for `batch_a_apply.py`,
which applies them itself) and one with. Both start from the live database
as it is now, which since 2026-11-10 has S0-M4 applied (see "The bundle
sends created_at" below): they load `get_class_bundle` and `get_gradebook`
as they were before it and then that migration, so the two come out as the
live functions of today and `live-function-md5.txt` holds those
fingerprints.

```bash
BASE="harness.sql score-prelude.sql score-tables.sql bundle-prelude.sql bundle-tables.sql \
  ../2026111001_assessment_created_at_in_bundle.sql student-submit-prelude.sql \
  ../20261025_questionnaires_tables_and_functions.sql ../20261025_questionnaires_templates.sql \
  ../20261025_student_submit.sql ../20261025_student_submit_phone.sql \
  ../20261025_student_submit_token_80.sql ../20261025_phone_reports.sql \
  ../20261101_questionnaire_identity_check.sql ../20261101_questionnaire_slip_fixes.sql \
  ../20261103_slip_password_kept_for_live_slips.sql batch-a-tables.sql batch-a-prelude.sql \
  class-writers-prelude.sql"
PGPORT=54329 PGDATABASE=fv_a_pre python3 run.py $BASE
PGPORT=54329 PGDATABASE=fv_a python3 run.py $BASE ../2026110901_score_rows_same_class.sql \
  ../2026110902_grade_return.sql ../2026110903_student_card.sql ../2026110904_student_sessions_page.sql

PGPORT=54329 PGDATABASE=fv_a_pre python3 batch_a_apply.py
PGPORT=54329 PGDATABASE=fv_a python3 grade_return.py
PGPORT=54329 PGDATABASE=fv_a python3 student_page.py
PGPORT=54329 PGDATABASE=fv_a python3 score_rpcs.py
PGPORT=54329 PGDATABASE=fv_a python3 grade_return_race.py        # about four minutes
PGPORT=54329 PGDATABASE=fv_a_pre python3 grade_return_race.py    # the baseline: the same calls with no Batch A
```

What each covers:

- `batch_a_apply.py` meets the migrations the way production will: scores
  first, then the four files. Each file is one transaction that sets a lock
  timeout and runs its checks first; a function that is not the live one, a
  score row in another class or files out of order stop it there with
  nothing created. Every function the batch patches or copies starts as the
  live one (20 fingerprints); the backfill makes every existing grade
  Returned and changes no score row (a checksum of the four score tables
  before and after); every class has the student page off and no Return
  Grades choice; a second run of all four files changes nothing.
- `grade_return.py` runs every case in `tests/fixtures/grade-state-cases.json`
  through the score RPCs, the triggers and `student_submit._returned_grade`
  (the same file runs through `shared/grade-state.js`). Then: Missing on
  scored work accepted as before and hidden from the student, and what is
  sent for an Overall level on each kind of work; `return_grades`; the class
  settings, and a class leaving When I Return Them returning what was
  waiting; each bulk path by name (the restore from a new backup, an old one
  and a 30 by 40 class, `move_rubric_scores`, Duplicate Class, Copy
  Assessment, the two bulk clears); deleting a criterion that has a ticked
  box in each order the cascades can run, a checkbox, a competency, a rubric
  and a student; a statement that adds and changes rows of one grade; an id
  re-pointed by hand; what a student is sent when the work's scoring has
  changed; the working copy `grade_return` keeps (what a save changed is
  read from it, a write with the triggers off leaves it behind, the
  migration's last two statements repair it); the class's sync-cursor row
  made when it is missing; `grade_return`'s rows going with their student,
  assessment or class though it has no foreign keys; a restore over a class
  that exists; then who can reach what. At several points and at the end
  every `grade_return` row must hold the grade as the score tables have it.
- `student_page.py` runs the card RPCs and `card`, `verify_card`, `page`,
  `seen` and `done` as the edge function calls them: five wrong tries in a
  row and the slow lock (fifteen in 7 days), Unlock and Unlock All, Reissue
  with a new password, Cards Work Until, a fresh session
  from the start screen and Add Another Card joining one, midnight in the
  class's time zone, Done, the per-address limit of 300 in 15 minutes, a
  slip's code answered as unknown and not counted toward it, housekeeping,
  the log. A draft never comes back from
  `page`: by hand, then for 300 seeded random saves, edits, clears, returns
  and setting changes. Missing and Excused show no result. Last, no function
  in `student_submit` but `_returned_grade` names a score table.
- `score_rpcs.py` with Batch A loaded: everything it pinned still holds for
  a teacher's own class, and every way in against another class's
  assessment, competency, criterion or checkbox is refused (each RPC, then a
  direct insert and update on each table), for Teacher B's records and for
  another class of Teacher A's own.
- `grade_return_race.py` uses several connections and commits (it cleans up
  after itself). Two saves on one grade: the second waits and the draft
  stays a draft. A Return and a tick both waiting on a level being saved:
  the student is given the level, whichever goes first. Then the matrix:
  each of 45 RPCs, 300 calls on its own connection aimed at the rows the
  others are using, against two connections of score saves, against two of
  `return_grades`, and against both; then all of them at once. The delete
  scenarios work down a pool of 300 rows while the saves and returns follow
  on the same rows. After every run each `grade_return` row must hold the
  grade as the score tables have it, in a state the table allows, with its
  student and assessment still there, and no draft may be left in a class
  that does not hold grades.

Result on 2026-11-10, on Postgres 17.11 (what production runs) and on 18.6,
the same on both: `batch_a_apply.py` 84 of 84, `grade_return.py` 280 of 280,
`student_page.py` 216 of 216, `score_rpcs.py` 236 of 236 (176 of 176 without
Batch A), `grade_return_race.py` 435 of 435. With Batch A loaded the earlier
suites pass as before: `student_submit.py` 79 of 79,
`questionnaire_identity.py` 47 of 47, `phone_reports.py` 37 of 37,
`questionnaires.py` 42 of 42. (Before S0-M4 was applied live and the two
bundle functions joined these databases, `batch_a_apply.py` was 82 of 82
and `score_rpcs.py` 234 of 234: the two more checks in each are that
`get_class_bundle` and `get_gradebook` are the live functions.)

File 04 also raises the slip route's per-address limit from 60 unknown codes
in 15 minutes to 300, as for cards (one number in `student_submit.open`,
patched in place). `student_submit.py` reads which is loaded: its two checks
on that limit run with 299 misses and miss number 300 on a Batch A database,
and with 59 and 60 on one without.

### The matrix: deadlocks per RPC, three runs added up

One lock per class: the class's `course_sync_cursor` row, which every writer
already takes through the sync-cursor triggers after its statement's rows.
Batch A takes it in that position and nowhere earlier, and reads and writes
`grade_return` only while holding it (`2026110902_grade_return.sql`, header,
4). Each cell is deadlocks (calls that died with 40P01) of calls made. The
last column is the same calls on the database without the four migrations.

| RPC                                           | against saves  | against returns | against both    | today, no Batch A (saves) |
| --------------------------------------------- | -------------- | --------------- | --------------- | ------------------------- |
| `upsert_score`                                | 0 of 2,810     | 0 of 2,823      | 0 of 3,677      | 0 of 2,743                |
| `upsert_tag_score`                            | 0 of 2,650     | 0 of 2,869      | 0 of 3,503      | 0 of 2,572                |
| `upsert_rubric_score`                         | 0 of 2,678     | 0 of 2,817      | 0 of 3,479      | 0 of 2,540                |
| `set_rubric_check`                            | 0 of 2,135     | 0 of 2,399      | 0 of 2,538      | 0 of 2,480                |
| `save_score_comment`                          | 0 of 2,662     | 0 of 2,734      | 0 of 3,474      | 0 of 2,606                |
| `save_score_report_note`                      | 0 of 2,420     | 0 of 2,760      | 0 of 3,675      | 0 of 2,647                |
| `set_score_status`                            | 0 of 2,403     | 0 of 2,745      | 0 of 3,778      | 0 of 2,631                |
| `clear_score`                                 | 14 of 2,707    | 0 of 2,820      | 12 of 3,585     | 3 of 2,738                |
| `clear_row_scores`                            | 12 of 2,380    | 0 of 2,314      | 11 of 2,636     | 10 of 2,791               |
| `clear_column_scores`                         | 4 of 2,351     | 0 of 2,291      | 3 of 2,618      | 3 of 2,552                |
| `fill_rubric`                                 | 38 of 2,942    | 0 of 2,756      | 38 of 3,781     | 14 of 2,925               |
| `return_grades`                               | 0 of 2,580     | 0 of 2,713      | 0 of 3,964      | -                         |
| `update_course`                               | 0 of 2,555     | 0 of 2,739      | 0 of 3,667      | 0 of 2,433                |
| `create_assessment`                           | 0 of 3,845     | 0 of 4,978      | 0 of 4,966      | 0 of 4,878                |
| `update_assessment`                           | 0 of 2,436     | 0 of 2,735      | 0 of 3,748      | 0 of 2,669                |
| `save_assessment_tags`                        | 0 of 2,387     | 0 of 2,756      | 0 of 3,692      | 0 of 2,746                |
| `duplicate_assessment`                        | 0 of 3,736     | 0 of 4,735      | 0 of 4,893      | 0 of 4,923                |
| `delete_assessment`                           | 0 of 2,988     | 0 of 2,855      | 0 of 4,542      | 0 of 2,803                |
| `upsert_rubric (nothing removed)`             | 0 of 2,777     | 0 of 2,701      | 0 of 3,037      | 0 of 2,932                |
| `upsert_rubric (criteria and boxes removed)`  | 73 of 3,706    | 0 of 4,189      | 78 of 4,929     | 57 of 4,680               |
| `delete_rubric`                               | 136 of 3,015   | 0 of 2,526      | 345 of 4,411    | 134 of 3,375              |
| `update_assessment + move_rubric_scores`      | 60 of 4,073    | 0 of 4,989      | 63 of 5,119     | 28 of 3,741               |
| `upsert_subject`                              | 0 of 2,671     | 0 of 3,229      | 0 of 3,766      | 0 of 2,824                |
| `upsert_competency_group`                     | 0 of 2,686     | 0 of 3,225      | 0 of 4,116      | 0 of 2,923                |
| `upsert_section`                              | 0 of 2,651     | 0 of 3,217      | 0 of 3,884      | 0 of 3,005                |
| `upsert_tag`                                  | 0 of 2,409     | 0 of 2,768      | 0 of 3,709      | 0 of 3,453                |
| `remove_section`                              | 0 of 2,394     | 0 of 2,752      | 0 of 3,923      | 0 of 2,543                |
| `delete_tag`                                  | 0 of 3,501     | 0 of 3,126      | 0 of 5,107      | 0 of 3,056                |
| `delete_section`                              | 229 of 3,080   | 0 of 3,004      | 339 of 3,781    | 84 of 2,829               |
| `delete_subject`                              | 278 of 3,100   | 0 of 2,985      | 363 of 3,723    | 100 of 2,886              |
| `delete_competency_group`                     | 0 of 2,254     | 0 of 2,682      | 0 of 3,503      | 0 of 2,546                |
| `create_student_and_enroll`                   | 0 of 2,216     | 0 of 2,974      | 0 of 3,536      | 0 of 2,743                |
| `update_enrollment`                           | 0 of 2,233     | 0 of 2,517      | 0 of 3,618      | 0 of 2,539                |
| `withdraw_student`                            | 0 of 2,387     | 0 of 2,720      | 0 of 3,797      | 0 of 2,545                |
| `delete_withdrawn_student`                    | 0 of 3,223     | 0 of 2,670      | 0 of 4,878      | 0 of 3,281                |
| `import_json_restore`                         | 0 of 3,961     | 0 of 4,091      | 0 of 4,938      | 0 of 4,329                |
| `issue_student_cards`                         | 0 of 1,700     | 0 of 2,452      | 0 of 1,582      | -                         |
| `set_cards_work_until`                        | 0 of 2,376     | 0 of 2,727      | 0 of 3,912      | -                         |
| `mark_student_cards_printed`                  | 0 of 2,076     | 0 of 3,238      | 0 of 1,951      | -                         |
| `unlock_student_card`                         | 0 of 2,123     | 0 of 3,052      | 0 of 1,945      | -                         |
| `unlock_all_student_cards`                    | 0 of 1,418     | 0 of 1,969      | 0 of 1,399      | -                         |
| `reissue_student_card`                        | 0 of 2,244     | 0 of 3,012      | 0 of 2,083      | -                         |
| `student: seen`                               | 0 of 2,383     | 0 of 2,777      | 0 of 3,590      | -                         |
| `student: page`                               | 0 of 4,720     | 0 of 8,233      | 0 of 4,712      | -                         |
| `student: card and verify_card`               | 0 of 1,719     | 0 of 2,482      | 0 of 1,730      | -                         |
| **all that are clean against saves, at once** |                |                 | 335 of 169,675  | 207 of 64,516             |
| **all at once**                               |                |                 | 1047 of 161,372 | 826 of 97,145             |
| **total**                                     | 844 of 121,761 | 0 of 139,146    | 2634 of 493,942 | 1466 of 267,568           |

After every run, deadlocks included, every `grade_return` row was right: 0
rows wrong.

Every RPC is clean against returns alone. Thirty-six of the 45 are clean
against saves. **Nine are not, with or without Batch A**: the three clears,
`fill_rubric`, a rubric save that removes a criterion or a checkbox,
`delete_rubric`, `move_rubric_scores`, `delete_section` and
`delete_subject`. A save locks its score row and then the class's cursor
row. Each of the nine already holds the cursor row when it goes for a score
row a save has, because the cursor triggers fire after every statement and
after the first level of a cascade. Batch A changes none of the nine and
adds no lock they could meet in a new order: no dead call was waiting on a
`grade_return` row in any run, and every one of the 3,382 deadlocks the
server logged in the three full runs was between live RPCs (a Return or a card call appears in a
few only as a third call waiting in line). It does make them collide more
often under this load, about twice as often here: every call now does the
triggers' work while holding the cursor row (the table under Timing, below),
so more saves are waiting in line when one of the nine arrives. A reviewer
checked that time alone explains it: a trigger that only burns about 0.6 ms
and takes no lock reproduces the doubling. Ending them means the cursor triggers firing at
commit instead of after each statement, on all 38 tables that have one;
that is a change to the live schema outside this batch.

The two all-at-once rows also pit the RPCs against each other, and some of
those pairs deadlock today too (`update_assessment` and
`save_assessment_tags` both rewrite one assessment's links), so the row of
RPCs that are clean against saves is not clean against itself.

A Return or a student's `seen()` waiting in line when two such calls collide
could be the one Postgres stops; it holds nothing they want, so it waits
again (`_grade_return_lock_first`). In these runs no Return died.

Five rows (`delete_rubric`, `save_assessment_tags`, `update_enrollment`,
`upsert_section`, `upsert_subject`) and the two all-at-once rows were run
again, three times each way, once the live bodies were loaded, so every row
of the table is for live functions. Nothing changed: `delete_rubric` still
deadlocks with saves, the other four are still clean, and the count of RPCs
that are not clean is still nine.

Timing on Postgres 17.11, which is what production runs, measured with
`batch_a_cost.py` on a production-sized class (32 students, 70 pieces), one
quiet call each as a signed-in teacher, the best of up to three runs (the
machine is shared, and a run now and then comes out two or three times
slower). The script commits the class it makes, so it wants a database of
its own:

```bash
PGPORT=54331 PGDATABASE=fv_cost_pre python3 run.py $BASE          # without Batch A
PGPORT=54331 PGDATABASE=fv_cost python3 run.py $BASE $MIGRATIONS  # with the four files
PGPORT=54331 PGDATABASE=fv_cost_pre python3 batch_a_cost.py
PGPORT=54331 PGDATABASE=fv_cost python3 batch_a_cost.py
```

| One quiet call                                | without Batch A | with, helpers as SQL (as first verified) | with, helpers as plpgsql (now) | Postgres 18.6: without, with |
| --------------------------------------------- | --------------- | ---------------------------------------- | ------------------------------ | ---------------------------- |
| `upsert_score`                                | 0.46 ms         | 0.88 ms                                  | 0.68 ms                        | 0.28, 0.42 ms                |
| `upsert_tag_score`                            | 0.37 ms         | 1.13 ms                                  | 0.71 ms                        | 0.25, 0.42 ms                |
| `upsert_rubric_score`                         | 0.33 ms         | 1.12 ms                                  | 0.70 ms                        | 0.27, 0.45 ms                |
| `clear_score` on one rubric grade             | 0.31 ms         | 0.70 ms                                  | 0.70 ms                        | 0.33, 0.47 ms                |
| `fill_rubric`, 5 criteria                     | 0.84 ms         | 3.85 ms                                  | 1.74 ms                        | 0.47, 1.44 ms                |
| `clear_row_scores`, one student               | 5.2 ms          | 11.4 ms                                  | 11.6 ms                        | 4.9, 9.7 ms                  |
| `clear_column_scores`, 32 students            | 2.7 ms          | 5.6 ms                                   | 5.7 ms                         | 2.7, 5.4 ms                  |
| deleting a section                            | 4.2 ms          | 15.3 ms                                  | 15.1 ms                        | 4.5, 11.8 ms                 |
| deleting a rubric used by 24 pieces           | 503 ms          | 717 ms                                   | 720 ms                         | 519, 699 ms                  |
| a fill for 30 students, 5 criteria (30 calls) | 28 ms           | 117 ms                                   | 56 ms                          | 19, 44 ms                    |

Every save does a little more work: a quarter to a third of a millisecond on a
single score, and a rubric fill takes about twice as long. Bulk clears and
deletes take 1.4 to 3.6 times as long, all still under a second.

**The figures this README and the PR gave before were measured on Postgres
18 only.** File 01's four helpers were SQL-language functions, and Postgres
17 plans an SQL-language function again in every statement that calls it,
where 18 keeps the plan. On 17 that made a 30-student fill take 81 ms with
file 01 alone, against 28 ms without it. The helpers are plpgsql now (the
owner's ruling: rewrite before applying), which keeps its plan for the life
of the connection on both versions:

| File 01 alone, Postgres 17.11      | without | helpers as SQL | helpers as plpgsql |
| ---------------------------------- | ------- | -------------- | ------------------ |
| `upsert_score`                     | 0.46 ms | 0.53 ms        | 0.33 ms            |
| `upsert_tag_score`                 | 0.37 ms | 0.85 ms        | 0.30 ms            |
| `upsert_rubric_score`              | 0.33 ms | 0.82 ms        | 0.28 ms            |
| `fill_rubric`, 5 criteria          | 0.84 ms | 2.75 ms        | 0.66 ms            |
| a fill for 30 students, 5 criteria | 28 ms   | 81 ms          | 23 ms              |

With the helpers in plpgsql, a save with file 01 costs what it costs today,
on either version.

**A read through row security does not.** The new policies make a longer
check for every row read. The same class, read as its teacher, the best of
three rounds of 20:

| A read as the class's teacher, 17.11      | today   | Batch A, helpers as SQL | Batch A now (plpgsql) |
| ----------------------------------------- | ------- | ----------------------- | --------------------- |
| every `score` row of the class (736)      | 2.3 ms  | 4.2 ms                  | 4.0 ms                |
| every `tag_score` row (2,496)             | 7.2 ms  | 11.7 ms                 | 13.1 ms               |
| every `rubric_score` row (3,840)          | 10.5 ms | 18.1 ms                 | 20.4 ms               |
| every tick (3,840)                        | 10.6 ms | 18.0 ms                 | 20.4 ms               |
| `get_gradebook`, the fallback class load  | 49.4 ms | 63.9 ms                 | 68.1 ms               |
| `get_class_bundle`, the normal class load | 11.4 ms | 11.6 ms                 | 11.6 ms               |

A read through the policies costs about twice what it costs today, with
either form of the helpers, and plpgsql about a tenth more than SQL on
reads (the reverse of saves, where SQL was three times slower). The normal
class load is unaffected: `get_class_bundle` is SECURITY DEFINER and does
not run the policies. The fallback load (`get_gradebook`) and anything else
that reads a class-sized score table as the teacher pays about 10 ms for
each such table; the bulk clears' share of that is already in the table of
calls above. The plan of the read is the same with either form (the helper
called once a row, in the filter; the SQL form was never inlined, being
SECURITY DEFINER with a search_path of its own).

This paragraph used to say that reads "cost the same as before". That
compared the two forms of the helpers with each other, not with today, and
its figures do not reproduce. The reviewer of the helper rewrite measured
the numbers above first; they came out the same here.

File 02's own SQL-language helpers (`_grade_copy`, `_grade_copy_of`,
`_grade_copy_entry`, `_grade_return_holds`, `_grade_copy_in_use`) and file
04's `_returned_grade` are slower on 17 than on 18 for the same reason
(`_grade_copy` of a rubric grade: 0.36 ms a call on 17 against 0.24 on 18,
both with a 0.2 ms round trip in them). Each was tried as plpgsql on 17 and
none got reliably faster (the copy is built by nested calls, and the gain
on one is lost on the next), so they are left as they were verified.

A restore of a 30 by 40 class
(4,800 score rows) took between 0.3 and 0.7 s on 18.6; the triggers stand aside
during a restore and it sets the state in a few statements. `grade_return`
holds a second copy of every grade: 851 kB at 2,240 graded cells, 389 bytes
a cell on average, beside 2.0 MB for the four score tables together.

What the last verify pass found and the SQL does not fix: the repair
statements at the end of file 02 do not add a `grade_return` row that is
missing (running the whole file again does, through its backfill); a
hand-made restore with `grade_returns` and no `courses` row, into an As Soon
As I Save class, can leave a draft; orphan rows left by a delete with
triggers off are skipped by the two read RPCs but visible to a direct
select; and after five caught deadlocks `_grade_return_lock_first` lets the
sixth fail, with nothing in the server log for the five.

Not verified: the live server itself (everything here ran on a local
Postgres 17.11, the version production runs, and on 18.6; the live
server's settings and hardware are not this machine's), cascades from the
tables this harness does not carry, and how often a collision happens in
real use.
