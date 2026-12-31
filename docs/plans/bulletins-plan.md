# Bulletins Build Plan (2026-11-17)

A one-way class feed. The teacher posts a bulletin; students read it on the first tab of their page; the teacher sees who has seen it. A Quick Poll and a Whiteboard are two kinds of bulletin, and either opens full screen on the classroom TV. Students cannot post or reply, apart from Whiteboard sentences, each of which reaches the teacher first.

Board: "Bulletins Artboard" (https://claude.ai/artifact/FjK3VcG1A6M31nn8vVVB38), version 5: D1 and D2 (Quick Poll), E1 to E3 (Whiteboard), F (Learner Profile). Write each builder's brief from the board as it stands that day.

**Stage 1 is built and released** (B1a to B1g, #1607 and after): the teacher's tab, the Dashboard tile, the phone's tab, the student's first tab, Seen and reactions, a bucket of its own (`bulletin-files`), migrations `2026111801`, `2026111803`, `2026111809`. The phone's Edit, Delete, Pin and Share are released, and Edit's change of kind and files is on the server (`docs/decisions/topics/observations-and-bulletins.md`; migration `2026121001` is applied).

## Stage 2. Quick Polls and the TV Screen

Boards D1 and D2. A poll is a bulletin with choices (the teacher's own, Scale 1 to 5, or Our Groups). A student taps once and can change it until the teacher presses Close Poll. The teacher's page shows totals, and names under each choice with Show Names. **The TV screen** (Post and Open the TV Screen) shows totals only, full screen, building as answers arrive (asked every 2 seconds), and "Closed" with the final totals afterwards; a long question steps down in size and holds two lines. It opens full screen in place and can open in a window of its own to drag to a second screen. Students see their own answer and "Your teacher sees your answer. The class sees totals only. It isn't part of your grade."; a closed poll keeps their answer and says it is closed. The server refuses an answer on a closed poll and a choice that is not the bulletin's. **A poll's answers never reach reports or grades.** "A groups poll becomes the groups" is the stage's last item, dropped if it would touch the assessment form.

Slices: B2a M3 and the `bulletin-answer` route; B2b the teacher (make a poll, names, Close Poll, the TV screen, the phone); B2c the student answers.

## Stage 3. Whiteboard

Boards E1 and E2. Colin's rule (Nov 17): every sentence reaches the teacher first; pointing at it crosses it out; a click deletes it.

- Nothing reaches the TV until the teacher presses Show These N on the TV, which shows exactly the sentences listed; one that arrived since waits and carries "New".
- A delete is marked on the server at once, so it can never be shown; Undo for 8 seconds; then it is removed for good, and a clean-up removes any a closed laptop left behind. A deleted sentence counts for nothing and is kept nowhere.
- Nothing moves under the pointer: a deleted row collapses in place to "Deleted Tyler's sentence · Undo". After a delete the pointer must move 4 px before another row crosses out. Each delete has its own Undo; Show clears any Undo still waiting.
- The TV says how many are up ("6 of 9 on the Board"), pages through them, caps each at 4 lines, and shows no names unless Names on Screen is on for that bulletin.
- Keyboard: Tab or arrows move focus without crossing out; Delete or Backspace deletes. Touch: the first tap crosses out and shows Delete and Keep.
- The student's phone says "Sent to your teacher" for every sentence and never changes. A student never sees another student's sentence except on the TV.
- The server refuses a sentence on a closed bulletin, caps its length, and allows three per student per bulletin.
- A teacher whose laptop only mirrors to the TV approves from the phone, so the phone's queue (B3d) ships in this stage.
- **My Group** (B3e, last) reads an assessment's groups. A student's phone shows a group as a count ("With Your Group (3)"), never names.

Slices: B3a M4, the `bulletin-sentence` route, the clean-up; B3b the teacher's queue, Show These N, Undo, the TV; B3c the student writes; B3d the phone's queue; B3e My Group.

## Stage 4. Learner Profile

Board F. "In Bulletins" on the Learner Profile tab: bulletins seen, polls answered (that, never what), sentences shown on the TV and how many with a group, then the student's own shown sentences. No percent, no level, nothing that feeds a grade. **Add as Observation** opens the observation dialog with the sentence filled in (`ObsCapture.openDialog` gains an option for the words). Slices: B4a M5; B4b the section.

## Data still to add

| Migration                  | Adds                                                                                                                                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M3 `…_bulletin_polls`      | Poll choices and Closed on `bulletin`; `bulletin_answer`; `close_bulletin`, `bulletin_live`; `student_submit.bulletin_answer`                                                                        |
| M4 `…_bulletin_whiteboard` | `bulletin_sentence`; Names on Screen; `show_bulletin_sentences`, `delete_bulletin_sentence`, `restore_bulletin_sentence`; `student_submit.bulletin_sentence`; `fv_bulletin_cleanup` on its own timer |
| M5 `…_bulletin_profile`    | `bulletin_student_summary(student)`                                                                                                                                                                  |

M3 and M4 also change `list_bulletins` and `student_submit.bulletins` to answer with polls and sentences. A student's own writes wait on the phone with no connection ("Saved on this phone. It'll send when you're back online."). Nothing rides Realtime. The TV and the queue ask every 2 seconds, for that one bulletin, only while showing. Each stage's migration goes to Colin early; the edge function is deployed after it.

## Not in this plan

A web page, text file or EPUB on a bulletin (its own slice, if Colin wants it). Web Push. Replies or students' own posts. Bulletins in backups, Duplicate Class or Copy to Another Class. A participation grade. Realtime.

## For Colin, not started

1. Assignment-card links open at once; only links inside a handout ask first. Making cards ask too changes behaviour for every student.
2. `student_submit.seen` has no hourly limit and does not check that a piece was returned (the old tables' function, `database/old/30-functions.sql`). It shows nothing to anyone; tighten it when that function is next opened.
3. The app's blue button (#007aff with white) measures 4.02 to 1, under the 4.5 to 1 line; the boards use #0066cc. Its own small change.
4. The district privacy officer: Bulletins record what each student has seen and, later, answered and wrote. Whether to ask before real classes use polls and sentences is his.

## Risks

- **A student sees what they should not** (another student's name, a sentence not shown). Every rule is in the database with a test that asks the server directly; both database slices get an independent review.
- **A sentence on the TV that should not be there.** The server never sends the TV an unshown or deleted sentence; Show sends only the listed ones.
- **Load from timers.** Sized for today (30 phones in a room: one read a second). Measure before school scale.
- **CI and the live database.** App code that calls a new function cannot merge until its migration is applied (`scripts/check-db-drift.mjs`), so bring the SQL to Colin early.
