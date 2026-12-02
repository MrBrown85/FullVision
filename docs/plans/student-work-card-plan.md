# The Student Work card on the assessment form (2026-12-01)

**Status.** A plan; slices S1 and S2 are being built (draft pull requests). Colin approved the board on Dec 1 ("build it"). What needs new stored data or a call from him is under "Waiting on Colin" and is not built.

**What it is for.** The card asks too much at rest and in long sentences. At rest it becomes one row; every other row shows only on Yes, in short common words ("be accessible for low english speakers"), with one answer column.

**Board.** "Student Work on the Assessment Form", copies at `~/.claude/projects/-Users-brown-colin-FullVision/handoff-student-work/board/` (serve the folder over http; `support.js` sits beside the `.dc.html` files). `Main.dc.html` is the working card, `Students.dc.html` the top card's Students row; the rest are states of those two. A workboard: build from the app's CSS and the rules here, not the board's CSS.

## Colin's calls (do not reopen)

1. At rest the card is one row, "Do Students Send You Their Work?" No / Yes. Every other row shows only on Yes (today the recording and group rows show on No).
2. "What Can They Send?" is five ticks, three across: Photos, Files, Text Editor, Recording, Link. The last tick on cannot be turned off. ("pdfs can just be 'files'"; "instead of writing it should say Text Editor"; "just say recording or link".)
3. The quiz answer leaves this card ("Yes, take it off"). A quiz starts from New Quiz in the + New Assessment menu; an existing quiz still opens and edits.
4. Groups move to the top card's Students row: beside Individual / Pair / Group a switch "Students Make Their Own Groups" ("…Own Pairs" for Pair); when on, "With My Permission" and, for Group only, "How Many in a Group?", a stepper reading "Any Number", then "Up To N".
5. "Who Sends the Work?" is off the form. Group work is always shared: "any member of a group can submit the work- it doesn't matter and it's not a setting".
6. Recording: "Maximum Length", a stepper reading "No Limit", then "N Min". For Pair / Group with a number set, "In All / Each Student", default In All.
7. Late work: "Can Students Send It Late?" No / Yes; on Yes a date box "Assignment Close Date (optional)", empty meaning it stays open. Shown only when the piece takes work and has a due date.
8. Last row: "Can Students Read Your Feedback?" No / Yes.
9. Layout: one answer column (every control 32 px, same width and left edge, No first); a line icon before each top question; follow-ups indented; a hairline between groups only; no blue blocks, "New" tags or grey explaining sentences; question beside answer when the list is 744 px or wider, answer under it below that; pointing at or focusing a tick lights its button in "<First Name> Sees".

## Rules every slice follows

- `docs/design.md` and `docs/testing.md` in full. Title Case; the 4 px scale; `LINE_ICONS` on every button with a word; text through `esc`; no grade math; Demo Mode works.
- **A stored value the form does not offer is left exactly as stored** unless the teacher changes that row. This covers `after_due = 'term'` (PR #2209) and existing "Each Student" group pieces.
- No migration and no `student-submit` change in S1–S3. Each tick saves to a field that exists today, or is not drawn.
- New code goes in new files (`teacher/page-assignments.js` and `shared/data-student-work.js` are at their size limits); new styles in a new stylesheet, not `teacher/assignments.css`.
- Check the form at 1366 × 640, 1536 × 740 and 1920 × 950, in the wide font, light and dark, and by keyboard.

## What is built today

- `teacher/assign-form-work.js` draws the card: Students Send (No / Yes, Photos / Yes, Photos or PDFs / They Answer a Quiz), Can Students Send After <due>? (Yes, Marked Late / Until <day> / No), Who Sends the Work? (pairs and groups), Do Students See What You Write on Their Work?, and "<First> Sees".
- `teacher/assign-form-rec.js` adds the recording block (Can They Send a Recording?, About How Long?, Can They Paste a Link Instead?) and the group block (Can Students Make Their Own Groups?, How Many in a Group?), with blue "New" tags. Both flags (`recordings`, `workTogether`) are on by default since Dec 1.
- `teacher/quiz-builder.js` takes "They Answer a Quiz" from the card (`answers`, `chosen`, `takeAnswer`); where Send Work is off it draws its own small card (`teacher/quiz-card-draw.js`, `_ownWorkHtml`). New Quiz (`teacher/assign-toolbar.js` menu → `newQuiz` in `teacher/page-assignments.js`) opens the form and presses the quiz answer through `QuizBuilder.startNew`.
- The Students row is `_studentsRowHtml` in `teacher/assign-form.js`; Individual / Pair / Group is `AssignCollab`.

## The stored field behind every control

| Control                                      | Stored (per piece, `set_assessment_student_work` or `RecordingData.settingsOut`)          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Do Students Send…? No / Yes                  | `students_send`: `nothing` / `photos` / `photos_files`                                    |
| Photos                                       | none: every piece that takes work takes photos                                            |
| Files                                        | `students_send = 'photos_files'` (off: `photos`)                                          |
| Text Editor                                  | none: every piece that takes work takes writing (student-writing plan, decision 6)        |
| Recording                                    | `takes_recording`                                                                         |
| Link                                         | `takes_link`, kept only with a recording                                                  |
| Maximum Length, In All / Each                | `recording_minutes` (null: No Limit), `recording_minutes_per` (`all` / `each`)            |
| Can Students Send It Late?, date             | `after_due` `stop` (No) / `keep` (Yes, empty box) / `until` + `accept_until` (Yes, a day) |
| Can Students Read Your Feedback?             | `students_see_markup`                                                                     |
| Students Make Their Own…, With My Permission | `self_groups`: `no` / `yes` (switch on, permission off) / `ok` (both on)                  |
| How Many in a Group?                         | `self_group_max` (null: Any Number)                                                       |
| (gone) Who Sends the Work?                   | `group_work`: new pair and group pieces save `group`; a stored `each` is left as it is    |

**What today's data can say.** Files, Recording and Link-with-Recording can be turned on and off. Photos and Text Editor are always on and cannot be turned off; a Link with no Recording cannot be stored. S1 draws only the ticks that can be pressed honestly (Files, Recording, and Link while Recording is on); the preview shows that photos and writing are always taken. The full five come with S4.

**`after_due = 'term'`** (PR #2209, set from Bulk Edit and the calendar, never from this form): the row shows Yes with the term's last day in the date box (`lateWorkWindow` / `termLastDay`). Leaving the box alone keeps `term`; a different day saves `until`; clearing it saves `keep`; No saves `stop`. Any other value the row does not know is left as stored until the row is pressed.

## Slices

| Slice | What                                                                                                                                                                                                                         | Files it owns                                                                                                                                                             |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1    | The card's new shape: the rest row, What Can They Send? (as above), Maximum Length, the late row with its date box, Can Students Read Your Feedback?, Who Sends off, the quiz answer off the card, icons, the answer column. | `teacher/assign-form-work.js`, `teacher/assign-form-rec.js`, a new `teacher/assign-form-work-*.js` and stylesheet, `teacher/quiz-builder.js`, `teacher/quiz-card-draw.js` |
| S2    | The group switches in the Students row.                                                                                                                                                                                      | `teacher/assign-form.js` (the row), a new file beside it, the S1 stylesheet                                                                                               |
| S2b   | New Quiz's own way in, if S1's form-side change is not enough: the smallest edit to `newQuiz`.                                                                                                                               | `teacher/page-assignments.js` handler only; `teacher/assign-toolbar.js` untouched if possible                                                                             |
| S3    | After #2209 merges: `term` in the late row as above.                                                                                                                                                                         | the late row                                                                                                                                                              |
| S4    | (waiting) Photos and Text Editor ticks that turn off; Link without a Recording. A migration and a `student-submit` change.                                                                                                   | `migrations/`, `supabase/functions/student-submit/`, `shared/data-student-work.js`, `s/`                                                                                  |
| S5    | (waiting) The student page's line under the ways in, in Colin's words.                                                                                                                                                       | `s/send-writing.js`                                                                                                                                                       |

Order: S1 and S2 now; #2209 merges first, then S1 merges main in and takes S3's rule. S4 and S5 wait for Colin. Each pull request gets an independent review against the board before it merges.

## Waiting on Colin

1. **New stored data.** Turning Photos off, turning Text Editor off, a Link without a Recording. Each needs a migration and a `student-submit` edge-function change; he sees the SQL first (CLAUDE.md rule 1).
2. **Existing "Each Student" group pieces.** What they become changes what group-mates can see on work already handed in. Until he decides they keep `each`, with no control showing it.
3. **The student page's line** "Photos or PDFs. Working in Word, PowerPoint or Google? Save it as a PDF, then choose it here." (`s/send-writing.js`, and the same line in the form's preview) needs his wording now that files of other kinds are taken.
4. **Does a recording stop at Maximum Length, or only warn?** Today the number is a target ("About How Long?") and the student page shows it as one.
5. **The groups switch on a piece that takes no work.** Students make their own groups only from the send block, so S2 shows the switch only when the Student Work answer is Yes. He may want it always.
6. **`term` shown as a date** (the orchestrator's call above) until he says otherwise.
