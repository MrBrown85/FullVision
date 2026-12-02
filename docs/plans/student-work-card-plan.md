# The Student Work card on the assessment form (2026-12-01)

**Status.** Being built: F1 and F2 are on a draft pull request. Colin approved the board on Dec 1 ("build it") and the database change for the five ticks the same night ("I approve that, too."). What still needs a call from him is under "Waiting on Colin" and is not built.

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
- Only D1 writes SQL or touches `supabase/functions/`; the form and student-page slices build to the Data section and work in Demo Mode before D1 is applied.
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
| Photos                                       | `takes_photos` (new, see Data)                                                            |
| Files                                        | `students_send = 'photos_files'` (off: `photos`)                                          |
| Text Editor                                  | `takes_writing` (new, see Data)                                                           |
| Recording                                    | `takes_recording`                                                                         |
| Link                                         | `takes_link`, on its own (see Data)                                                       |
| Maximum Length, In All / Each                | `recording_minutes` (null: No Limit), `recording_minutes_per` (`all` / `each`)            |
| Can Students Send It Late?, date             | `after_due` `stop` (No) / `keep` (Yes, empty box) / `until` + `accept_until` (Yes, a day) |
| Can Students Read Your Feedback?             | `students_see_markup`                                                                     |
| Students Make Their Own…, With My Permission | `self_groups`: `no` / `yes` (switch on, permission off) / `ok` (both on)                  |
| How Many in a Group?                         | `self_group_max` (null: Any Number)                                                       |
| (gone) Who Sends the Work?                   | `group_work`: new pair and group pieces save `group`; a stored `each` is left as it is    |

## Data: the contract every slice builds to

Two new columns and one rule changed; nothing else in the schema moves. Every existing piece keeps behaving exactly as today.

| Tick        | Stored                                                                                                | Default, and what existing pieces hold   |
| ----------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Photos      | `assessment.takes_photos boolean not null`                                                            | `true` (every piece takes photos today)  |
| Files       | `students_send = 'photos_files'` on, `'photos'` off (the names stay; `'photos'` now means "no files") | unchanged                                |
| Text Editor | `assessment.takes_writing boolean not null`                                                           | `true` (every piece takes writing today) |
| Recording   | `takes_recording` (exists)                                                                            | unchanged                                |
| Link        | `takes_link` (exists), now allowed with `takes_recording` false                                       | unchanged                                |

- **Yes / No** stays `students_send`: `'nothing'` is No; `'photos'` or `'photos_files'` is Yes. A piece set to No keeps its ticks as stored, so No then Yes brings them back.
- **At least one kind.** With `students_send <> 'nothing'`, at least one of `takes_photos`, Files (`students_send = 'photos_files'`), `takes_writing`, `takes_recording`, `takes_link` is on. The server refuses a change that leaves none (`22023`); the form never sends one (the last tick on cannot be turned off).
- **`set_assessment_student_work(p_assessment_id, p_patch, p_idempotency_key)`** takes two more patch keys, `takes_photos` and `takes_writing` (booleans; anything else `22023`), and its answer (`_assessment_work_json`, also in `list_course_submissions`' `assessments`) carries both. `set_assessment_recording` is unchanged except that the at-least-one rule applies to it too when it turns a recording or link off. Both stay idempotent through their keys.
- **The student page's read** (`student_submit.work`, each piece's `send` in `s/`) adds `takes: { photos, files, writing, recording, link }`, booleans, beside today's `takes` (`'photos'` / `'photos_files'`, kept for an old cached page). The recording read (`settings`) already carries `takes_recording` and `takes_link`.
- **`student-submit` refuses a kind that is off** with `{ ok: false, error: 'kind_off' }` and stores nothing: a photo page (an image) when `takes_photos` is false; a PDF's page when Files is off; `writing_start` / a send carrying writing when `takes_writing` is false (`writing_save` drafts are kept, never refused, so nothing typed is lost); a recording part when `takes_recording` is false; `rec-link` when `takes_link` is false. A piece's kinds are read when the send starts.
- **Everything in the Word-file flow follows the Text Editor tick (`takes_writing`), not Files** (Dec 2, after the reviews of D1 and P1). Today every piece that takes writing takes a Word file: a .docx comes in as writing, its pictures become pages, its original is kept, a .doc or Pages file is sent as it is, and inside that flow the page offers "Send a PDF" / "Choose a PDF Instead". The 27 live pieces set to `photos` (Photos on, Text Editor on, Files off) take all of it, and must go on taking it. So a page made inside the Word flow is sent with `from: 'word'` (that flow's PDF options too) and is taken while `takes_writing` is on, whatever Photos and Files say; Files governs only a PDF chosen on its own (`from: 'pdf'`). A piece with every default behaves exactly as today, on today's released page and on the new one.
- **The client data layer** (`shared/data-student-work.js`, at its size limit, so the code goes in a new `shared/data-work-kinds.js` it calls): `getAssessmentStudentWork(cid, aid)` adds `takes_photos` and `takes_writing` (`true` when absent: Demo Mode's stored rows and an older server); `saveAssessmentStudentWork(cid, aid, w)` sends them when they differ from what is stored; `window.WorkKinds.of(w)` → `{ photos, files, writing, recording, link }` from a piece's answers, and `WorkKinds.anyOn(kinds)`, for the form and the student page. Demo Mode keeps both keys on its stored row like the others.

**As D1 built it** (migration 2026120205, where it differs from the list above):

- `set_assessment_student_work` also takes `takes_recording` and `takes_link`, so all five ticks land in one save: as two calls, turning Photos off and Recording on is refused or not by which lands first. `saveAssessmentStudentWork` sends them that way.
- A page in a send may say where it came from (`from`): `photo` needs Photos, `pdf` needs Files, `word` (any page made inside the Word-file flow) needs Text Editor. A PDF reaches the server as pictures of its pages, so the server holds Photos against Files only as far as the page says; a page that does not say is taken while Photos or Files is on. P1 sends `from`.
- A file sent as it is and a Word file's original are not refused, whatever the ticks say, until slice D2 (below), which gates them on Text Editor.
- `WorkKinds.known(cid)`: whether a save for the class may name the kinds. True in Demo Mode; signed in, once the class's work list has been read and the server has shown it keeps them (the list says `work_kinds`, with or without a piece in the class). `getAssessmentStudentWork` cannot say, because it adds both keys when absent.
- Files is the Yes itself, so it is not remembered across No: a piece that took only files comes back from No with no tick on, and the form turns one on.

**Before D1 is applied**, the form reads `takes_photos` and `takes_writing` as `true` when absent. Signed in, it offers turning Photos or Text Editor off, and a Link with no Recording, only when `WorkKinds.known(cid)` says the class's server keeps them; otherwise those ticks stay on and pressing them does nothing, so a patch an older server would refuse is never sent. Demo Mode has all five from the start. D1 merges first all the same.

**`after_due = 'term'`** (PR #2209, set from Bulk Edit and the calendar, never from this form): the row shows Yes with the term's last day in the date box (`lateWorkWindow` / `termLastDay`). Leaving the box alone keeps `term`; a different day saves `until`; clearing it saves `keep`; No saves `stop`. Any other value the row does not know is left as stored until the row is pressed.

## Slices

| Slice | What                                                                                                                                                                                                                                                     | Files it owns                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1    | The database and data layer, from the Data section: the migration (after #2209), `set_assessment_student_work`, `student-submit`'s refusals and read, `shared/data-work-kinds.js`. A draft until applied; Colin sees the SQL.                            | `migrations/`, `supabase/functions/student-submit/`, `shared/data-student-work.js`, `shared/data-work-kinds.js`                                                                            |
| F1    | The card's new shape: the rest row, the five ticks, Maximum Length, the late row and its date box, Can Students Read Your Feedback?, Who Sends off, the quiz answer off the card, New Quiz's own way in, icons, the answer column, the preview lighting. | `teacher/assign-form-work.js`, `teacher/assign-form-rec.js`, new `teacher/assign-form-kinds.js` and `teacher/assign-form-card.css`, `teacher/quiz-builder.js`, `teacher/quiz-card-draw.js` |
| F2    | The group switches in the Students row.                                                                                                                                                                                                                  | `teacher/assign-form.js` (the row), a new file beside it, F1's stylesheet                                                                                                                  |
| F3    | After #2209: `term` in the late row as above.                                                                                                                                                                                                            | the late row                                                                                                                                                                               |
| P1    | The student page's ways in follow the ticks (`takes` from D1): no camera without Photos, no Write It Here without Text Editor, and so on.                                                                                                                | `s/`                                                                                                                                                                                       |
| D2    | The server refuses kept files and Word originals when Text Editor is off: `file_start` and `original_start` answer `kind_off` with `takes_writing` false. Applied only AFTER P1 is released.                                                             | `migrations/`                                                                                                                                                                              |
| P2    | (waiting) The student page's line under the ways in, in Colin's words.                                                                                                                                                                                   | `s/send-writing.js`                                                                                                                                                                        |

Order: #2209, then D1 (migration applied on Colin's OK), then F1 and F2 (one pull request or two), F3 folded into F1 if #2209 is in by then, then P1, then D2 once P1 is released. Each pull request gets an independent review before it merges.

**Why D2 waits.** D1 (migration 2026120205) holds a send's pages and writing to the ticks, and takes a file sent as it is and a Word file's original exactly as before, whatever the ticks say. The released student page offers a Word file on every piece that takes writing, and a stale copy of it goes on doing so after a teacher turns Text Editor off. Refusing those on the server before the page follows the ticks would fail a send the page itself invites. Until D2 that one rule is the page's alone (P1). D2 gates them on `takes_writing`, as the rest of the Word flow, not on Files.

## Waiting on Colin

1. **Existing "Each Student" group pieces.** Decided (Colin, Dec 2: "Yes, switch them"): group work is always shared. Live had four group pieces still stored as `each`, none taking work and none with a send; they were set to `group` on Dec 2 (`group_pieces_shared`, applied through Supabase). No group or pair piece is `each` now.
2. **The student page's line** for Photos and Files without Text Editor. Decided (Colin, Dec 2): "Send photos or a PDF. Made it in Word, PowerPoint or Google? Save it as a PDF first." It shows only for those ticks, where Word files are not taken.
3. **Does a recording stop at Maximum Length, or only warn?** Decided (Colin, Dec 2: "Yes, warn only"): it warns and never stops; the teacher sees how far over (`docs/decisions/2026-12-02-recording-length-warns.md`).
4. **The groups switch on a piece that takes no work.** Students make their own groups only from the send block, so F2 shows the switch only when the Student Work answer is Yes. He may want it always.
5. **`term` shown as a date** (the orchestrator's call above) until he says otherwise.
