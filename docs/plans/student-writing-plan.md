# Students' typed work: Write Your Work

Colin, Nov 27 2026: students need to submit their actual work as rich text, not just a note. Paused Nov 27 at the week's usage limit; resumed Nov 30. The artboard is "Write Your Work" (https://claude.ai/artifact/UbxkmVAmAL1GbVZ6rFPg6Q); the SQL is `migrations/2026112702_student_writing.sql`. W1 is applied, W2 is on `main`, W3's routes are deployed (Nov 30, from main @ 7fb9858e, checked file by file against the commit), W4, the student's editor, is on `main` behind the flag, and W5, the teacher's reading view, is built behind it (Demo Mode's sample writing is on the KMT & States of Matter Lab). Not in W5: the Dashboard inbox's stacks show writing alone as their plain lined sheet, not its first lines. The artboard was not open to W4's build (it is on Colin's other account): W4 follows this plan's words and `docs/design.md`.

## Colin's decisions (Nov 27 2026)

1. **Kept as text in the database**, not turned into page pictures.
2. **Formatting:** bold, italic, underline, bulleted and numbered lists, two heading sizes, and tables ("lists and tables, yes"). Links show as text but are not clickable. A paste from Google Docs or Word keeps those and drops the rest (fonts, colours, sizes, pictures). Allow-list on the way in and on the way out.
3. **Length:** about 20 pages, 60,000 characters; a count shows near the limit.
4. **Drafts saved on the server** every few seconds, with a quiet "Saved"; they follow the student across devices; nothing stays on a shared device after sign-out; the teacher sees nothing until Send.
5. **Teachers pin comments to passages**, like Google Docs ("this needs to be a state-of-the-art app"); students see them when the work is returned. Rubric and overall comment unchanged.
6. **Any assignment that takes work** (photos or photos and files) also accepts writing. No new Student Work setting.

Design: "the rich text editor and submission should both be FullVision design spec, and should be really intuitive and clean, no fluff." Constraints: data stays in Canada, the student's side goes through `student-submit`, no third-party editor service.

## What exists already

- **Sending work** (`s/send.js`, `send-routes.ts`): Check and Send offers Use the Camera and Choose a File, a Note for Your Teacher and Send N Photos. A send is `send-start` (or `replace`), one upload per page, then `send-finish`; Unsend is `unsend`; a revision goes `revise-start`, uploads, `revise-finish`. Every send is idempotent through its request id and limited to 20 an hour a card.
- **The grader** (`teacher/grader-*.js`, DECISIONS "The grader with Mark Up built in"): one frame; the work pane with Fit Width | Whole Page, zoom, turn and Mark Up ▾ on a floating bar; the rubric beside or over it; Return & Next in the foot.
- **Mark Up's rule** for what a student sees: marks are kept as `working` and copied to `given` at Return; the student sees `given` when Students See Mark Up is on and the piece is not Missing or Excused. Pinned comments follow the same rule exactly.

## The data model

Writing is a small JSON document, never HTML. The database checks every write against one rule (`public._writing_plain`), so nothing else can get in.

```
{v: 1, blocks: [...]}                    at most 5,000 blocks
  {t: p | h1 | h2, c: runs}              paragraph, heading, smaller heading
  {t: ul | ol, items: [{c: runs, lvl?}]} bulleted or numbered list, lvl 0 to 3
  {t: table, rows: [[{c: runs}]]}        1 to 100 rows of 1 to 20 cells, all rows as long as the first
  run: {x: text, b?, i?, u?, a?}         bold, italic, underline; a = a link's address, shown as text only
```

**Plain text** is each line's runs joined; lines (a paragraph, a list item, a table row) joined by a line break; a row's cells by a tab. The 60,000 limit counts the plain text in characters (Unicode code points, as PostgreSQL's `length()` counts them; JavaScript must count with `[...s].length`, not `s.length`). A pinned comment's `start` and `end` are offsets into the same plain text, so a comment stays on its passage whatever the screen width or zoom.

Three tables, row security on and no policy or grant: the functions below are the only way in.

| Table                | One row per             | Holds                                                                                                |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| `writing_draft`      | student and piece       | the draft: body, plain, chars, rev, saved_at. Never read by a teacher function.                      |
| `submission_writing` | submission              | the writing sent: body, plain, chars, the draft rev it came from. Deleted with its submission.       |
| `writing_comments`   | submission with writing | the teacher's comments, `working` and `given` as Mark Up keeps marks; each `{id, start, end, text}`. |

What happens to writing when sent work goes away: Unsend, Unsend My Revision, the teacher's Unsubmit (Delete) and Replace Them all put the writing back as the student's draft, unless the student has a newer draft (then that is kept). Keep Photos Until removes photos, never writing. Deleting a class, piece or student deletes its drafts.

## The functions

For the student page (service_role only, each starting with the card session check, called only by `student-submit`):

| Function                       | Does                                                                                                                                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `student_submit.writing`       | the draft, each version sent (newest first) and, once returned, the comments given. Reads only.                                                                                                                                 |
| `student_submit.writing_save`  | saves the draft against `base_rev`; a repeat of the last save is answered as saved; a stale base answers `changed` with the draft as it is. 900 saves an hour a card. Takes no class lock, so autosave never waits for grading. |
| `student_submit.writing_start` | a send with writing (new, replace or revision) through the same functions photos go through. Writing alone is handed in at once; with photos, they upload and the phone finishes as today.                                      |

For the teacher (authenticated, as `save_markup`): `get_submission_writing(submission)` and `save_writing_comments(submission, comments, base_rev, idempotency_key)`, which replaces the list (a stale rev is `changed`, nothing saved; a used key replays; in a class that returns at once they are given at once). A comment pinned to the writing counts as grading started, as a mark does: no Unsend or Replace after it.

Existing functions patched (each behind its live md5): `_send_begin` and `revision_start` take a last `p_draft_rev`; `send_finish`, `revision_finish`, `unsend`, `revision_unsend`, `delete_submission`, `finish_work_upload`, `_markup_give`, `_markup_on_release`, `_grading_started`, `_submission_json` (`writing: {chars, start}` for the class's lists) and `student_submit.work` (`writing` on sent work, `draft` on each piece). With no writing in play each behaves exactly as before; the harness proves the released edge function's calls answer the same and leave the same rows with and without the file.

## The `student-submit` routes

A new file, `supabase/functions/student-submit/writing-routes.ts`, kept to the same rules as `send-routes.ts` (named statements, replies copied field by field, logs hold counts, never words).

```
{route: 'writing', session, enrollment_id, assessment_id}
{route: 'writing-save', session, enrollment_id, assessment_id, body | null, base_rev}
{route: 'writing-send', session, enrollment_id, assessment_id, intent: new | replace | revision,
   pages: [{width, height}], draft_rev, note, followed_plan, request_id}
```

`writing-send` answers as `send-start` does (submission id, one-time upload links for any pages); a send with pages finishes through the existing `send-finish` or `revise-finish`. A body over 600,000 bytes is refused before the database (`too_long`); a body the rule refuses comes back from the database as 22023 and is answered `bad_writing` and logged as a bug, since the browser builds the JSON to the rule. `work` already carries the new fields once the migration is in. Every other route is held to 120,000 characters of request; `writing-save` alone takes up to 640,000. The route rebuilds the writing by the database's rule both ways, so a body it lets through and the database refuses (22023) is a bug on one side.

## The screens

### The student: Write Your Work

- **Check and Send** gains a third way in, **Write It Here**, under Use the Camera and Choose a File. The grey line under them becomes "Photos or PDFs. Working in Word or Google? Copy it and paste it into Write It Here." Once there is writing, its card shows the title line and first lines with Edit; photos show below as now. The send button names what goes: Send My Writing, Send 2 Photos, Send My Writing and 2 Photos.
- **The editor** fills the screen: ‹ back and the piece's title, a quiet Saved at the right; one toolbar of icon buttons (Bold, Italic, Underline | Heading, Smaller Heading | Bulleted List, Numbered List | Table); the page under it as a white sheet. On a phone the toolbar sits above the keyboard. Keyboard shortcuts as in every editor (⌘/Ctrl B, I, U; Tab and Shift-Tab indent a list item or move between cells).
- **Saved** is the only status: Saving… while a save is out, Saved after, Not Saved when the connection is gone (it keeps trying). The count shows only from 55,000 characters ("58,240 of 60,000"); past 60,000 typing stops and a paste that would pass it is refused with a plain sentence.
- **Paste** from Google Docs or Word keeps the allowed formatting and drops the rest, in the browser, before it lands.
- **Another device:** a draft changed elsewhere since this one loaded is shown here if this device has nothing unsaved; with unsaved words on both, one question: Keep This One or Use the Other One.
- **Sign-out** (Done, idle, another tab, midnight) saves what is unsaved first and then empties the editor; no draft is kept in storage on the device.
- **Revision:** Send My Revision opens the editor on a copy of the writing returned, with the teacher's comments beside it, so the student edits instead of retyping.
- **Returned work** (`s/feedback.js`): the writing with the comments given, each passage tinted and numbered, its comment in the margin on a Chromebook and under its paragraph on a phone.

### The teacher: reading and commenting in the grader

- **Writing is the first page** of the work pane, a white sheet at Fit Width, Whole Page and the zoom like a photo page; photos sent with it follow below. The chip in the top bar reads as now; its detail names "Writing" with any photos.
- **Comment** replaces Mark Up ▾ on the floating bar when the work is writing only; with photos as well, both show. Selecting a passage shows a small Comment button beside it; a click opens a card in the right margin of the sheet with the field focused; Enter saves, Escape cancels. Each comment is a tinted passage and a numbered card; clicking either lights up the other. Edit and Delete on the card. Comments save as Mark Up does (outbox, idempotency key, base rev).
- **Return** gives the comments with the rubric, the overall comment and any marks. The grader's existing waiting count includes comments not yet given.
- **Assignments and the work wall** show the writing's first lines on a sheet where a photo's thumbnail would be.
- **The phone** (`teacher-mobile`) reads the writing and its comments; adding comments on the phone is a later slice.

## Slices

Each is one pull request, built to `docs/testing.md`, behind the build flag `studentWriting` until W9.

1. **W1. The database.** This migration, applied on Colin's OK with its fingerprints, pre-check and post-check; then the schema snapshot, baseline and types refreshed.
2. **W2. The writing model** (`shared/writing-model.js`): JSON to the editor's DOM and back, the paste cleaner (Google Docs, Word, a web page), plain text and code-point offsets, the count. Pure functions, no screen.
3. **W3. The routes** (`writing-routes.ts`), deployed with the Supabase CLI and checked byte for byte after.
4. **W4. The student's editor** (`s/writing.js`, `s/writing.css`) and Check and Send, with Demo Mode at `#demo-card-send`.
5. **W5. The teacher's reading view** in the grader, Assignments and the work wall.
6. **W6. Pinned comments** in the grader, the data layer and Return.
7. **W7. The student sees them** on returned work and while revising.
8. **W8. The phone** reads writing and comments.
9. **W9. Turn it on:** the help article (`help/articles/`), the flag removed, STATUS and DECISIONS.

## Tests

- **Database** (`migrations/local-test/student_writing.py`, PostgreSQL 17, ICU en-US and C): the rule, drafts, sends with and without photos, every removal path, revisions, comments and when the student sees them, the tables' checks, the released edge function's calls unchanged, a race of every writer against each other, apply twice, each guard, the undo. 217 checks pass on ICU, 212 on C (the race runs on ICU).
- **The model** (vitest): every block and mark round-trips; the plain text equals the database's for the same fixtures (the fixtures are shared with the SQL harness); offsets in code points with emoji and accented letters; pastes captured from Google Docs, Word on Windows and Mac, and a web page keep only what decision 2 allows; 60,000 characters exactly fits and one more is refused.
- **Routes** (vitest, as `student-submit-batch-c-routes.test.js`): fields named and copied, refusals passed on, sizes refused before the database.
- **Browser** (Playwright, Demo Mode): a student types, formats, pastes, sees Saved, sends, unsends and finds the draft back; a second tab picks up the draft; the teacher comments on a passage, returns, and the student sees it pinned; a revision starts from the returned writing. Phone and Chromebook sizes, wide font, Reduce Motion. Autosave timing under a 4–6× CPU slowdown. WebKit for the editor, since contenteditable differs most there; a real iPhone and iPad before W9.

## Not in this plan

Pictures in writing, comments from the student back to the teacher, suggestions or tracked changes, word counts for teachers, AI of any kind, and printing writing (a later question for Colin).

## Risks

- **contenteditable differs by browser**, mostly in lists, tables and paste. The model owns the document; the DOM is redrawn from it after every structural change, so a browser's own markup never reaches the server.
- **Offsets drift** if the browser and database count differently. One fixture set checked on both sides.
- **Autosave and the outbox.** Draft saves are not queued in the offline outbox (a stale queued draft would overwrite newer work); they retry in place and show Not Saved.

## Handoff (Nov 30 2026)

Handed to another account mid-W6. W1 to W5 are on `main` (W3's edge function deployed from main @ 7fb9858e), all behind `studentWriting`; none of it is released (the last release is #2050).

**W6 is finished** (the pull request from `claude/writing-comments-w6`). One gap stays open by choice: signed in, To Return counts waiting comments only for submissions the grader has opened, since no class list carries writing's waiting state; and `save_writing_comments` is not coalesced in the outbox (each save is its own entry, with the rev it will make).

**The approved design** is the artboard "Pinned Comments on Student Writing" (https://claude.ai/artifact/PSmAAoLB9FkYLJRAK173Ac, on the old account: Colin shares it). Colin approved its revised row: Comment with nothing selected pins to the sentence clicked; a ✕ on the card, no Cancel; From the Bank fills the field to edit, most used first; Add to Bank keeps a typed comment in the rubric's overall comments; the comment column shows only while there are comments; the writing's words stay at reading size and reflow. For W7: on a phone each comment sits under its paragraph; on a Chromebook in a column, the returned screen 960 px wide.

**W7 is built** (the student sees the comments on See Your Work, and beside the editor while revising). Its `work` reply change (`writing` on sent work) reaches students only once `student-submit` is deployed again, on Colin's OK. W7's `student-submit` change is deployed (from main @ c7235225). **W8 is built** (the phone's grading card shows writing and the teacher's comments, read-only). **W9 is built**: the build flag is on, the help article is `help/articles/comment-on-student-writing.md`, and STATUS and DECISIONS say so. Still owed before teachers rely on it: a check on a real iPhone and iPad (WebKit fails at sign-in on the old Mac for every student spec). W9 needs a real iPhone and iPad check: WebKit fails at sign-in on the old Mac for every student spec, so the editor has not run in WebKit.

**W10, the phone adds comments** (after the release, on Colin's word): on the grading card, a tap on a sentence or words selected with a long press shows Comment, which opens a sheet in the phone's form style (Return for Revision's) with the words quoted, the field, From the Bank and Comment; a tap on a comment opens it with Save and Delete Comment. `teacher-mobile/grade-writing-comments.js`.
