# Student Page Build Plan (2026-11-09)

The build of the "Photo Submissions" artboard (https://claude.ai/artifact/GhXQnhDhoxsdfbvVq8QfjF) and the server behind it: Draft and Returned grades, student cards, the student page, Send Work, grading a submission on desktop and phone, Mark Up, Reflect on Feedback, revisions, group work, My Learning and the Work Wall. Behind the per-class build switch. Colin's 25 answers of Nov 9 are in `docs/DECISIONS.md`, "Student page build answers (2026-11-09)", and the rulings after them in the entries that follow it.

**Built and released:** S0 to S14, S18-T1 (PR 962) and S18-F1 (PR 1034), S16-T1 (PR 963). The shape they rest on: one grader (`shared/grader.js`); Draft and Returned kept by triggers on the score tables, with one file of worked cases run by `shared/grade-state.js` and the SQL; `calc.js` with a returned-only score set for anything a student or family reads; Preview as Student and the real page both built by `shared/student-view.js`; card codes the database cannot read (DECISIONS, "Card codes the database cannot read (2026-11-10)"); a session belongs to a device, not a card, and a card stays signed in until Log Out (`docs/decisions/2026-12-07-card-stays-signed-in.md`).

## S15. Passkeys

**Goal.** "Cards enrol, passkeys return." After the first card scan, a student comes back with Face ID, a fingerprint or the phone's PIN. No Microsoft or Google sign-in.

**Waits on Colin:** his approval of the drafted screens and words (five choices for him) and of the migration (Batch E: a keys table and the SQL behind two routes, with the privacy page change).

**PRs.** `S15-M1` the keys table and the SQL behind two routes. `S15-F1` the offer after the first card check, and coming back with it. `S15-F2` a shared Chromebook signs in from the student's own phone. `S15-F3` the teacher removes a device's key. Files: `s/app.js`, the edge function, `teacher/student-cards.js`, `privacy.html`. A passkey attaches to the device's session, so no session rework is needed.

**Tests.** A student with no passkey loses nothing; cards and the identity check still work; no face or fingerprint data reaches the server; a removed key stops working. Every S3 test still passes with passkeys on. Demo Mode walks the screens with a stand-in.

## S16. MyEdBC Input and the Export Sheet

**Paused by Colin** (DECISIONS, "Student page build rulings (2026-11-10, late night)" 15). Marks and comments laid out the way MyEd wants them, from returned grades only. Boards: "MyEdBC Plugin: Reports › MyEdBC Input (FullVision)" and "Export Sheet in MyEd Order (FullVision)". It follows `docs/plans/myed-integration.md`.

**PRs.** `S16-M1` (Batch F) what Mark Ready and Save need to keep. `S16-F1` the MyEdBC Input table with the 500-character limit, Generate, Mark Ready. `S16-F2` the Export Sheet with Download CSV, Print and Copy. `S16-F3` it asks before using a class with drafts, as Progress Reports does. A draft of S16-F1 is in closed PR 1031 and on the local branch `s16-f1-myed-input` (commit `0f0bd762`), kept as the reference sketch (Colin, Nov 26); Reports has changed since, so S16 is rebuilt from this plan with the sketch beside it.

**Tests.** The MyEd code for a level is what `calc.js` gives (2.6 rounds to PRF); rows are in MyEd's order; a draft is never exported unasked. Done when the export for a test class matches MyEd's row order by hand.

## S17. The MyEd Extension

Not in this build (Colin, Nov 9, Q25). The three extension boards stay on the artboard.

## S18-F2. From the Student Page Report Blocks

Not built, on purpose. The board's In Their Words block quotes a reflection plan in a family report, but the Reflect screen promises "Only Mr. Brown sees this." on every reflection, and a test forbids any report file reading reflections. **Waits on Colin:** change that line, add a per-reflection "My teacher can share this", or drop the block. Their Goal is left out: it would repeat the Self-Assessment and Goal blocks.

## Also not built

- The quiz list is asked once per class open, so a quiz posted mid-class shows its buttons only after the student opens the class again (`docs/decisions/2026-12-04-student-page-reads-again.md`).
- "What's new" does not list feedback with no grade, and nothing checks before printing reports for pieces with a comment and no grade (`docs/decisions/2026-12-03-comment-only-feedback.md`).
- Your Feedback: Go Through the Notes (one note at a time). The help article's pictures of Your Feedback are not retaken.
- Group rows ("You", "Your Group"): Preview as Student shows no labels, and The Whole Rubric shows none.
- The Chromebook's pinned Hand In bar (`Chromebook.dc.html`). The front page's picture of the student page may still show Send My Work.
- Unsure: built since? Motion between the student page's tabs and screens.

## Loose ends listed as not built on Nov 11

Not rechecked one by one since; check the code before building any.

- S4: listing and opening questionnaires from a card (S4-F4's server side); the teacher's name beside each class in Your Classes; Preview from the grader and Back to Grader; Read Aloud. For Colin: whether Preview may show which returned pieces a student opened, and whether only Your Feedback counts as opened.
- S5: the HEIC decoder (its licence is Colin's call); the live camera viewfinder.
- S6: the "9" badge on Assignments in the top bar; per-row Submitted lines on whole-class grids.
- S7: a class made offline is not re-keyed before its photos send; Mark Up on the phone saves on Done or a page change, so marks are lost if the app closes with it open.
- S8: a teacher who turns Send Work off after photos were sent gets no reminder (for Colin).
- S9: place labels beside each note ("Headline"); a note's words in a bubble on the photo. For Colin: whether Mark Up counts as "started grading" (if not, a student could unsend a marked-up photo).
- S10: Make My Plan after the teacher answers; "Mr. Brown answered your question" in What Changed; the reflection rows on the Assignments page's one-student view; the board's Course Goal card; voice input. For Colin: whether a reflection saved as an observation may later be quoted in a report.
- S11: for Colin: while a regrade is a draft, the teacher's own views show the draft's grade.
- S12: the group's name chips on the student's card (counts only); a student's own Replace and Unsend on a group piece after adding pages; Delete Work for a group's work.
- S13: "All 8 Skills"; Read Aloud; Send It on Missing work.
- S14: Compare 2; Evidence Picks (not built until drawn, Q19).

## Risks that hold for any change here

- **A draft leaks to a student or family.** Students read grades through one SQL function; reports choose their score set in one place. Tests check both.
- **The graders drift apart.** One module, `shared/grader.js`; the guard test fails if any other file calls a score writer.
- **The grade math changes by accident.** The golden file from S0-P2 must pass unchanged in every PR that does not say "math" in its title.
- **Student data leaves Canada.** Storage and the edge function stay in `ca-central-1`; `s/` loads no Sentry.
- **Demo Mode calls the server.** `tests/demo-mode-no-server-calls.test.js` covers each new module and `s/`.
