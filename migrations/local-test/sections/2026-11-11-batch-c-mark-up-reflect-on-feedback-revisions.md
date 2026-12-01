# Batch C: Mark Up, Reflect on Feedback, Revisions, group work, My Learning (2026-11-11)

Two files. `../2026111120_markup_reflect_revise.sql` (C1) only adds: three
tables (`markup`, `revision_request`, `feedback_reflection`), two class
switches (`reflect_on_feedback`, `show_my_learning`), nine teacher RPCs, nine
student functions and their helpers, two triggers each on assessment and
enrollment that delete the new rows with their student or piece, and one on
submission that settles a revision's request before the revision is deleted
(review round 3). It changes no existing row, function (but Batch B's
`_grading_started`), trigger, policy or grant.
`../2026111121_markup_revise_grade_changes.sql` (C2) adds two functions,
two triggers on `grade_return` and one on `course`: whenever a grade is
returned (a write that stamps a new returned date), the marks on that piece
are given and a finished revision request is stored as done; when a class
stops holding grades, marks waiting on returned work are given. It writes
no grade row. C2 waits for the owner. Hiding a grade during a revision is not in Batch C
(Colin, Nov 11): a request for it answers `hide_not_available` with either
file, and nothing of Hide is in either.
The contract for the edge routes and the browser is `batch-c-contract.md`.

Batch C applies only after Batch B, so the harness builds the database as
live will be when Batch C is applied, in the apply order: everything
`card_codes_common.LIVE` loads, S3-M1, S4-M1 (`../2026111103_student_page_fields.sql`,
applied on live), Batch B's storage stand-in, Batch B's two files and its
review fixes (`2026111104_student_work_review_fixes.sql`). Batch B and its
fixes are on `main` now but not on this branch, so its files are read from
`BATCH_B_DIR` (a folder holding the three migrations and
`local-test/storage-stand-in.sql`): an extract of `origin/main` (at
`6137c856`; every fingerprint list taken from `7f5f34e5`, Batch B at
`8c36fe48` plus the fixes file, is current on it):

```bash
mkdir -p /tmp/bb && git archive origin/main migrations | tar -x -C /tmp/bb
export BATCH_B_DIR=/tmp/bb/migrations
PGPORT=54361 PGDATABASE=bc python3 batch_c_common.py build        # an empty database: live as it will be with Batch B
PGPORT=54361 PGDATABASE=bc python3 batch_c.py                     # both files, about a minute
PGPORT=54361 PGDATABASE=bc python3 batch_c_undo.py                # both undo scripts
PGPORT=54361 PGDATABASE=bc python3 batch_c_mutate.py              # 93 wrong versions of the SQL, about fifteen minutes
PGPORT=54361 PGDATABASE=bc python3 batch_c_fingerprints.py check  # are the fingerprint lists in the eight files current
```

If Batch B changes before it is applied, run `batch_c_fingerprints.py`
(without `check`) against a template built from the new Batch B: C1's guard
compares the Batch B functions it calls, and stops on any difference.

Where the fingerprints come from (refreshed 2026-11-11, PostgreSQL 17.11,
from a template built as above): the Batch A, S0-M4b, S0-M5 and S3-M1
functions from this branch's `migrations/` (main at `f825be77` merged in);
the Batch B functions from `8c36fe48`; `finish_work_upload`, `send_finish`
and `unsend` from the fixes file at `7f5f34e5` (C1 lists them so it stops
unless the fixes are in first; it calls none of them). S4-M1 replaced
`student_submit.page` and `_session_classes`; C1 neither calls nor
replaces either. Every list in the eight files was current on this base but
for those three new rows.

`batch_c.py`, by scenario:

- **apply1** (C1 on a database in use: a signed-in phone, work sent, a
  returned grade, a draft). Each guard stops the file at the guard with
  nothing changed (Batch B missing; a Batch A or Batch B function it calls
  changed; a function, column or trigger name taken). The pre-check is
  clean, and notices a changed function. Then the apply: **no existing
  catalog line changes** (only counts grow: dependencies, comments, the
  internal triggers of the new foreign key to `submission_file`); every
  existing function keeps its fingerprint; exactly C1's functions are new;
  **no row of any existing table changes in any column it had**; the
  phone's page is as before; both switches are off. The post-check is
  clean, and notices seven kinds of damage. A second run changes no catalog
  line and no row; a second run after one of its functions was replaced
  stops. The file is one transaction with a lock timeout and its guard
  first, no top-level statement writes a row, and a transaction reading
  `course` makes it give up after five seconds with nothing applied.
- **teacher**. The switches RPC (a patch writes only what it names; shapes;
  replay; another teacher; nobody). `save_markup`: revs, replay, a stale
  screen answered `changed` with nothing written, ten wrong shapes, another
  teacher, nobody, a page not handed in; marks wait in a class that holds
  grades and are given at once in one that does not (or with the page off).
  `list_assessment_markup`, `list_course_feedback`. `return_work`: returns
  the draft and gives the marks, replay, nothing waiting, another teacher; a
  mark erased before Return is never given. Deleting an assessment takes
  its marks.
- **markup**. Before Return the student is given nothing; the teacher's
  working copy is in no student answer (page, feedback, markup, work);
  after Return the marks and the counts; a later change waits; another
  student, another class, no session, a wrong shape; Students See Your Mark
  Up off; Missing; the page off; the stored photo is untouched; Unsend and
  deleting a student take the marks.
- **started** (C1 2b, decided by the owner: ruling 109). Batch B's
  `_grading_started` replaced: no grade and no marks is not started; one
  mark on one page is (given or not), for that student and piece only;
  Unsend, Replace and a Replace finishing after the teacher marked answer
  `grading_started` and remove nothing; every mark erased, not started
  again; a group-mate's marks do not lock this student; a draft alone still
  counts; marks on a revision's pages make it `grading` (no
  `revision_unsend`, no second `revision_start`) until erased. apply1 also
  checks C1's body is Batch B's text with one condition added, and that
  only that function's body changes; the undo puts Batch B's back exactly.
- **contract** (the points the Demo screens' builders found unclear). (f)
  Demo Mode's marks are taken and kept exactly; 22 wrong places and shapes
  are refused (off the page, a missing place, flat points, a colour not
  offered, an unknown key, v 2); the page's edges are on it. (b) `given` is
  the marks everywhere; `save_markup` answers `given_rev` and `waiting`.
  (e) a page drawn on and erased before any Return does not wait and is not
  given; a change after Return waits; nothing waits while the piece shows
  no marks. (i) `pages` and `work_pages`. (h) `group_file_links` rows carry
  `file_id` and `page`. (a) Make My Plan through `reply` (its refusals; kept
  by a reply without a plan; the newest plan is Your Plan From Last Time).
  (k) `answer_new` and `answer_seen` (no session, another student, twice, no
  grade row changed). (g) Only Me: kept as the teacher's note, clears the
  question, in no student answer, no reply to it, a follow-up noted Only
  Me. (c, d) the switch
  off: `reply` and `answer_reflection` answer `reflect_off`, both sides list
  no reflection, nothing is deleted, all back when it is on.
- **gone** (what C1's delete triggers do). With a marked page, a
  reflection and a revision request for two students on two pieces:
  withdrawing a student deletes nothing; deleting the withdrawn student takes
  only theirs; Delete Assessment takes only that piece's; a piece with none
  deletes none; the 30-day purge of a deleted class takes all of that
  class's and none of another teacher's.
- **reflect**. Every refusal (not returned, no grade, the switch off,
  another student, another class, not yet on the page, no session, a locked
  card, eight wrong shapes); yes with a plan; the same twice; sent again
  before an answer; the teacher's question list, answer (refusals, replay),
  the waiting mark cleared; Your Teacher Answered; no change once answered;
  `reply` (shapes, a follow-up, a second one refused, its answer); Your Plan
  From Last Time; one student never sees another's; the student's calls
  change no grade row; deleting an assessment takes its reflections.
- **revision**. `return_for_revision`: another teacher, another class,
  nobody, eleven wrong shapes, DIBELS, Hide (not in Batch C); a refusal writes
  nothing; made: the work returned with it, the first version and its
  grade kept, replay, already open. `set_revision_request`. The student's
  revision: another student, a wrong shape, Batch B's `send_start` and
  `send_finish` still refuse it, version 2, replay, missing pages, another
  student cannot finish it; both versions listed by Batch B's `file_links`;
  Batch B's `unsend` will not take it; sent again before grading (the first
  revision's files queued); `revision_unsend`; grading noticed when the
  grade changes; the student keeps the first grade while the new one is a
  draft; **returned, the new grade replaces the old and the first stays as
  history**; a new request marks the old done; Take Back; twenty an hour
  shared with Batch B; Send Work off; late after Revise By; deleting a
  student; a rubric piece's criteria; work on paper.
- **group**. One per Group: counts with no names, a member's pages reach
  the group and not another group, Add a Page as the member's own send,
  each Unsend takes only its own, marks on the group's pages, Each
  Student, odd and withdrawn members, Pairs, no groups made.
- **grants**. Nothing runnable by `anon`; student functions for the
  service role only; helpers for nobody; row security on the three tables,
  unreadable by `anon` and signed-in teachers; every SECURITY DEFINER
  function names `pg_temp` last; no student function reads `markup.working`
  or a score table.
- **race**. The same request twice at once for `return_for_revision`,
  `save_markup`, `return_work`, `answer_reflection`: the second waits for
  the class lock and gets the first's answer; one row. A revision finishing
  while a grade is saved waits and sees it.
- **apply2** (C2). Without C1 it stops; each guard stops it with nothing
  changed (a function it relies on changed, a trigger name taken); the
  pre-check is clean. Then **no existing function changes, one is new, two
  triggers are added on `grade_return`, nothing else in the catalog
  changes, and the apply changes no row**. The post-check is clean and
  notices damage; a second run, and C1 run again after C2, change nothing.
- **given** (C2). Marks given by `return_grades` from an older screen, by a
  class leaving When I Return Them, by a save in a class that returns at
  once, and when a grade's row is first made returned; not by a draft or a
  `seen()` row; the trigger function is runnable by nobody but its owner.

Review round 1 (`batch-c-review.md`; each scenario was committed first and
failed on the reviewed code, `73ba899e`):

- **closes** (C1's (b) 1 and 2), with C1 alone and with C2. The revision's
  grade returned by `return_work`, by `return_grades` and by a save in a
  class that returns at once: both sides told returned; stored as done
  (with C2 at once, by the trigger; with C1 alone at `return_work` or the
  next Batch C call); the revision's photos then deleted, still returned
  and no new revision; the grade then cleared and the clear returned,
  still returned. One way is left open with C1 alone: a revision's grade
  returned by a save, its photos deleted and its grade cleared by saves,
  with no Batch C call between, reads open (C2's trigger closes it). A
  revision returned at the same grade: `return_work` returns no grade and
  changes no grade row but ends the request; `revision_unsend` then
  answers `grading_started` and removes nothing; a Return with no revision
  in leaves a request open.
- **only_me** (C1's (b) 3). A note is kept for the teacher, not as the
  answer, and clears the question. A student with a note and one with
  nothing are told the same, call by call (`feedback`, `reply` with and
  without a follow-up, `answer_seen`, the same reflection again, a changed
  one); a changed question waits again; a real answer can then be sent and
  reaches the student; a follow-up noted Only Me is not sent, and a real
  follow-up answer can follow it.
  (The first round's Hide checks, `hide` and `hide_round1`, went out with
  Hide.)

Review round 2 (`batch-c-review-2.md`; each scenario was committed first and
failed on the code before its fix):

- **round2**, with C1 alone and with C2. (b) 1: a Return that holds the
  class while a revision's send waits for it came before the revision (the
  revision is in, `sent`, to both sides, stored open, and the student can
  still Unsend it); a Return that started before the send but got the class
  after it returned it. (b) 2: a send finishing under a request taken back
  and asked again answers `request_changed`, stores nothing, and a fresh
  send is version 3. (b) 4: `return_work` answers the pages it gave, for a
  student whose grade it returned and one with marks only; nothing the
  second time; Return for Revision's `returned` counts its page. (c) 2: C2's
  pre-check without C1 answers a row; its post-check notices a trigger
  recreated to fire on every update, on every insert, or once a statement.
- **put_back** (the review's new (a) 1), with C1 alone and with C2. In a
  class that holds grades, a returned grade changed and changed back, or a
  comment typed and deleted, with marks waiting (and again with a revision
  in): the grade row is as it was, the marks are not given and the teacher
  is still told they wait, the request stays open with the revision `sent`;
  then Return gives them, and a changed grade returned by `return_grades`
  gives them with C2 and returns the revision. In a class that returns at
  once each such save is a Return (a new returned date) and returns the
  revision (review (b) 3, as built).
- **hide_out** (Hide out of Batch C). With C1 alone and with C2, in both
  kinds of class: Hide answers `hide_not_available` and writes nothing (no
  request, no grade row, no mark, nothing remembered); Keep and Take Back
  answer in the same shape (`keep_grade` true, `grade_hidden`, `hidden`,
  `unhidden` false). No hide column, function or setting is left, and C2's
  file writes no `grade_return` row.
- **same_rows** (the review's `p2b.py`). One script of marks, Keep requests,
  a Hide request, revisions, put-backs, `return_grades`, `return_work`, the
  class leaving When I Return Them, the page turned off and on, the nightly
  repair and a restore, run on C1 alone and on C1 and C2: every
  `grade_return` and score row is the same; the requests differ only in
  being stored done.

`batch_c_undo.py`: C2's undo changes no row (marks given stay given, a
request stored done stays done) and leaves the catalog C1 alone left, line
for line; marks are then given only by `return_work`; C2 applies again
after it. C1's PART 1 stops every Batch C function and changes no row, while
Return and sending work still work; PART 1b puts every permission back.
PART 2 refuses while C2 is in and while the tables hold rows unless told to
discard; then the catalog is the one before C1, line for line, but for the
two dropped columns' slots on `course`; no row of a table that existed
before changes; a revision a student sent stays as Batch B's version 2,
which Batch B reads as the latest version. C1 applies again after it.

Review round 3 (`batch-c-review-3.md`; each scenario was committed first and
failed on the reviewed code, `b26cf1c7`):

- **revision_deleted** (F1), with C1 alone and with C2, in a class that
  holds grades (Return by `return_work` and by `return_grades`) and one
  that returns at once. A revision in, the teacher deletes it
  (`delete_submission`): open again to both sides, stored open; a changed
  grade then returned leaves it open; the student sends a revision again
  (version 2), which reads `sent`; the next changed grade returned returns
  it. The teacher's Replace Them on a revision keeps it the revision in
  (version 2, `sent`), and a changed grade returned by `return_grades`
  returns it. (A revision deleted after its grade was returned stays
  returned: `closes`, which now passes through the new `revision_gone`
  trigger.)
- **leave_holds** (F2), with C1 alone and with C2, for the class leaving
  When I Return Them and for its Student Page turned off. Marks drawn after
  a grade was returned wait; after the switch, with C2, they are given and
  the teacher is no longer told they wait; on a piece with Students See
  Your Mark Up off, and on a Missing piece, they are given as a Return
  gives them and the student sees none; marks on a piece with no returned
  grade still wait (as built); another teacher's class is left alone; no
  grade row is written; back in When I Return Them a change waits, and a
  class staying in it gives nothing. With C1 alone nothing is given until
  `return_work` or a save of marks.

`batch_c_mutate.py`: 93 wrong versions (77 of C1, 16 of C2), each applied
with its fingerprint lists stood aside and run against the behaviour
scenarios. Hide's 26 went out with Hide; 12 are wrong versions of review
round 2's fixes, 12 of round 3's. One (C2's trigger firing on a draft)
behaves as the right one and is noticed only by the post-check's comparison
of the trigger. Round 1's "the state reads returned from the revision's
photos" is now noticed by `round2`'s race checks (the new trigger settles
a revision before its photos go, so `closes` no longer tells the two
apart). Round 1's "return_work does not settle before it returns" went
out: with the new trigger and a request read open only with no revision
in, the settle after `return_grades` closes whatever the first would, so
that wrong version behaves as the right one (the call stays, as a guard).

Review round 2 (2026-11-11, PostgreSQL 17.11, from a clean clone of
`b3e5ad13`, Batch B from `origin/main` at `6137c856`): `batch_c.py` 634 of
634, the undo 36 of 36, all 82 wrong versions noticed, every fingerprint
list current.

The earlier suites with Batch C applied (2026-11-11; `origin/main`'s
suites in a scratch copy, each with one hook that applies C1 and C2 after
Batch B and its fixes; the hook is not in any branch), against the same
suite on the same base without Batch C. Every behaviour check passes; what
fails is listed:

- `submissions.py` (Batch B, fixes in): 562 of 563 without Batch C (the
  one is `score_rpcs.py`'s live snapshot, which now passes on `main`); 561
  with it, the one more the inventory "only `_returned_grade` names a score
  table": C1's student `feedback` and `markup` read `score.status`
  (Missing, Excused) and `feedback` cuts Before and After's first grade
  through `_grade_copy_in_use`.
- `submissions_fixes.py`: 188 of 188 without and with.
- `student_page_fields.py` (S4-M1): 259 of 259 without; 255 with. The 4:
  the same inventory, and three `batchb` checks that apply Batch B to a
  base that already has it. Every key and refusal of `page` is as before.

Review round 3 (2026-11-11, PostgreSQL 17.11, from a clean clone of
`batch-c-round3`, Batch B from `origin/main` at `6137c856`): `batch_c.py`
723 of 723 (`revision_deleted` 46, 18 of them failing on `b26cf1c7`;
`leave_holds` 32, 8 failing on `b26cf1c7`), the undo 36 of 36, every
fingerprint list current, all 93 wrong versions noticed. The earlier
suites, with the same hook: `submissions.py` 562 of 563 without Batch C
and 561 with it, `submissions_fixes.py` 188 of 188 both ways,
`student_page_fields.py` 259 of 259 without and 255 with, the same
failures as listed above.
