# Decisions

Settled product decisions made up to 2026-11-30. This file is no longer added to: from 2026-12-01 each new decision is its own file in [`decisions/`](decisions/README.md), so two pull requests never add to the same place. Don't reopen a decision here without a new file there that supersedes it.

## The Dashboard row fits the screen (2026-11-28)

The row always fills the window, never under 420 px, so the student cards sit below the fold. Only whole cards show, the rest behind "+ N More". Coming Up cards are solid, never dashed (dashed means a drop target).

## Points and Proficiency locks until Edit (2026-11-27)

Colin: "Users are accidentally dragging things and then forgetting where they had set them." The ruler is locked until Edit, which opens a draft; nothing saves until Save. Save asks only when a course % would change, and offers Undo. Use in Other Classes… copies the markers. A scale changed on another device is never overwritten (by recommendation, not Colin's ruling). No grade math changed.

## The Term Questionnaire is named Write Comments (2026-11-26)

Colin: "Write Comments", beside Print Reports: two verbs, two steps. Older docs and code names still say Term Questionnaire.

## Moves that touch marks may travel grouped by area (2026-11-26)

Colin: "Group by area (Recommended)". Pieces that touch marks may share one pull request per area, replacing step 1 of the Nov 12 method for moves made with `scripts/split/cut.mjs`. Each piece keeps its own commit and proof. A rename of a marks file's variables is not a move and goes to Colin first.

- Still needs Colin: changing how a mark is saved, queued, synced, returned or deleted.

## Size limits for new code (2026-11-26)

Colin: "Write the lint for it." A file may have 400 lines, a function 50. Longer code may not grow, and a shrink lowers its limit. Raising one is a hand edit with a reason. This replaces the 1,500-line limit.

## Approve and Next is always on (2026-11-25)

Colin: "don't grey it out. That will confuse users." This reverses the "I checked this" ticks.

1. **The ticks are gone**, code included.
2. **The button is never disabled and never greyed.** Where approving would print something wrong, a press scrolls to that box; the next press approves.
3. **The grey text that explained why it was off is gone.**
4. **The button's tooltip is always its usual words.**

## New Class in two steps (2026-11-25)

Colin: "Yes, two steps".

1. **Choose Courses, then Name Your Class.**
2. **What Create Class sets on its own is under Already Set for You, each behind Change.** All competencies are ticked, replacing "The BC curriculum bank" 4's Choose Competencies step. The Review step is gone.
3. **Description and Late Work Policy are left out of the wizard** (Colin: "Yes, leave out").
4. **A custom class goes straight to step 2.**
5. **Reporting Terms is set in the wizard (2026-11-27).** Colin: "teachers can't set reporting terms in setup? what the heck?" Change opens Class Settings' Reporting Terms section ("just reuse this").
6. **New Class no longer asks how the overall counts (2026-11-27).** Colin: it "makes almost no sense to someone signing up". Defaults stand; teachers change them on the Grading tab.

## Slips and phone report links are removed (2026-11-24)

Colin: "get rid of it. no students actually got them."

1. **Gone from the database and the code**, rows included; it cannot be undone.
2. **Cards and Reflect are untouched.**

## Per-student options on the Student Page (2026-11-17)

Colin: teachers "should be able to show/hide grades for individual students".

1. **Two options per student, each a class setting's exception:** Overall Grade (Use Class Setting, Show, Hide) and Student Page (Open, Paused). No reason is kept.
2. **Hidden means the server never sends it.** Preview shows what that student sees.
3. **The card list is Students.**
4. **Feedback Opened is off until Colin rules** (Wave 0 rulings 6 against "Student page build rulings (2026-11-10)" 10).
5. **A name opens a side panel.**
6. **Ticked rows get a bar.** Replace Card is Colin's name for it (Nov 24). Every change has Undo.
7. **Show Overall Grade names its exceptions.**
8. **Until the server has `list_student_page_options`, a signed-in class offers neither option.**
9. **Show and Hide are offered only where the class's Show Overall Grade row is.**

## Photos stay with the class (2026-11-17)

Colin: "Always keep them for as long as the course exists… If the course has not been opened for a year, delete the images." This replaces Keep Photos Until ("Wave 0 rulings" 6, "Grades, photos and sign-in on the student page" 5, "Student page build answers" 8 but its backups part, and "Student page build rulings (2026-11-10, late night)" 20's reminder).

1. **No choice to make.**
2. **Kept with the class, archived included.**
3. **Class deleted:** photos go at the 30-day purge.
4. **Not opened for a year:** handed-in pages go. Grades, comments and Mark Up stay; handouts are never deleted.
5. **"Opened"** is a teacher opening the class; background loads don't count.
6. **Choices made in building it, not ruled by Colin:** a table of its own for the stamp; a year is 365 days by the clock; Colin emails teachers before the release.
7. **A warning before the year runs out, and a restored class counts as opened.** The last 30 days show a line with Open Class.

## Grading tab: each preset says what it does, and the Course Percentage bar drags (2026-11-17)

Colin: "Yes, build it". Each preset says the numbers it would save. A line between two categories drags, moving weight between those two only; nothing saves until Save Categories. No grade math changes.

## Start-up draws the saved class list first (2026-11-13)

- **Colin ruled on 2026-11-13:** run the sign-in re-check beside the class load and draw this teacher's saved class list, locked, meanwhile. A failed re-check or another user's session wipes the device's class data and goes to Sign In. Nothing from the server shows, and nothing is written, until it passes. This changes D9 of `class-loading-plan.md`.
- **Colin ruled on 2026-11-14,** on the review's four choices:
  1. A revoked, unexpired session shows the saved class, locked, until the re-check answers.
  2. "Gate them": reads outside the data layer's sender wait too.
  3. "Drop on failure": writes queued before the re-check are dropped if it fails.
  4. "This device's": the class on screen stays open.

## Older scores landing over newer ones: measured before anything is built (2026-11-13)

An offline laptop can overwrite newer phone scores. **Colin ruled on 2026-11-13:** measure first, with counts only in Sentry. If it stays near zero, no versioning is built.

## A refused score is not resent; refusals are counted first (2026-11-13)

**Colin ruled on 2026-11-13:** do not build the resend, since it could put an older score over a newer one. Count refusals in Sentry, with nothing from the write. The lasting fix is a server-checked version on each score.

## The signed-out and signed-in roles can no longer create objects in schema public (2026-11-13)

Colin said yes: `revoke create on schema public from anon, authenticated;`, applied 2026-11-13. Nothing used the grant.

## Test-only code is deleted; code that tests use to reach real features stays (2026-11-13)

Code only tests call is deleted with its tests. Code that lets a test reach a real feature stays.

## Grade math may be touched; Colin's and Karen's scores must not break (2026-11-13)

> i approve things that touch grade math, but don't break colin or karen's scores

A grade-math change no longer waits for Colin if no number Colin or Karen sees changes. If one would move, it goes to him. Releases, live SQL and deletion stay his.

## The same-teacher rule was applied (2026-11-13)

The database checks that every record a row names belongs to the same teacher. Colin: "Approved".

## Wave 0 rulings (2026-11-13)

Colin: "you make the best practice decisions for Wave 0". The orchestrator's rulings; Colin can reverse any.

1. **One mark saves one mark.** Reviewed, built in steps, released alone.
2. **A criterion's level with mixed keys.** Every screen shows calc.js's level; both apps grade in roster order.
3. **The review of `87ed0faa`.** It must do "the one made later".
4. **The phone gets an Undo button.**
5. **The two `.xlsx` files stay where they are.**
6. **The student page.**
   - **Opened.** A teacher sees Opened and the date when the student opens Your Feedback.
   - **iPhone photos.** No HEIC decoder.
   - **Keep Photos Until.** _Replaced by "Photos stay with the class"._
   - **Mark Up counts as started grading.** Marked-up work can't be unsent.
   - **"Only Mr. Brown sees this." is kept.** Reflections never reach families.
   - **A regrade that is still a draft** shows only to the teacher.
   - **My Learning's math.** Nothing owed.
   - **Passkeys and MyEdBC Input** stay paused.
7. **Left for later:** class ownership and the per-table load.

## Marks may be moved; Colin and Karen must see no change (2026-11-12)

> change that to 'must not' delete colin or karen's marks as they see them. - they should not experience a change

- **Rule:** code that touches marks may be moved; Colin and Karen must see no change.
- **The permission is for moving code, not for changing how marks behave.** The method:
  1. A move-only PR with a byte-for-byte proof.
  2. The same real teacher actions on main and branch, matching after every step.
  3. An independent reviewer repeats it.
  4. The full browser suite.
  5. Small releases.
  6. Anything not identical goes to Colin.
- **Still needs Colin:** changing how a mark is saved, queued, synced, returned or deleted.

## Student-facing levels are proficiencies (2026-11-12)

Colin: "students don't see numbers-as-proficiencies. they only see the proficiency, because teachers may override it."

- **Rule:** in a Proficiency class nothing a student or family reads shows a level as a number. One piece's mark carries its + or −; a summary level is the word alone, the teacher's, through calc.js. A Both class shows "Proficient · B 82%"; Letter classes and teacher screens are unchanged. Points and Complete/Incomplete stay as they are.
- **Rulings, 2026-11-12 (later).** "go with your recommendations on all four":
  1. No override reason prints for families.
  2. Highest Now and Lowest Now print together, only when their words differ.
  3. Reports issued before 2026-11-12 reprint as they went.
  4. Their "changed since last issue" flag is accepted.
- **The Quick Report's columns (2026-11-12, later).**
  1. One **Result** column replaces Score and Out Of.
  2. No mark leaves the cell blank, in every style.
  3. A Proficiency class's summary drops Weight.
  4. Its last line is **Overall Proficiency**.
- **Assignment Grades matches the Quick Report (2026-11-12, later).**
  1. No mark: a blank cell.
  2. Points read "7 / 10".
  3. No proficiency word beside points in a Proficiency or Both class.
  4. A Both class's summary heading stays "Grade".
  - Complete, Incomplete, Missing and Excused keep their wording and marks ("✓ Complete", "✗ Incomplete").

## Handoff review rulings (2026-11-12)

1. **Order of work.** The save guard fix, then loading, then the split.
2. **Staging is held** until selling to schools comes up.
3. **The file split is not held.** Non-marks pieces first.
4. **"I approve whatever the council would approve."** Still Colin's: production SQL, releases, grade math, deletion, purchases, and split or factual calls.
5. **What the council settles at once.**
   - Keep `schema.sql`.
   - Keep the `curriculum_data.js` fallback.
   - Keep the `fv_backup` tables.
   - Drop no server function without a live check.
   - No Sentry tracing while reports leave Canada.
   - The save guard fix merges once a reviewer fails to break it.

## Grade calculation (2026-10-16)

- **D1 Category weights must total exactly 100** to save.
- **D2 Per-assessment weight.** _Superseded by the Factor._
- **D3 A proficiency level counts as level ÷ 4.** _Superseded by Proficiency percents; now the default._
- **D4 Extra credit:** up to 2× a maximum; the course % can pass 100.
- **D5 No drop-lowest.**
- **D6 Rounding:** whole or one decimal per class, whole for 10–12. The letter follows the % shown.
- **D7 Missing counts as 0.**
- **D9 Missing means labelled Missing** (Colin, 2026-10-30). A blank past its due date is just blank.
- **D8 + and − on every proficiency score** (Colin). A 3+ counts as 3.33.

## A level reads as it is printed (Nov 11, 2026)

Colin: "Make it so." A level reads as its printed figure, one decimal with a half rounding up, so 2.47 prints 2.5 and reads Proficient. The word and + or − follow it, so number and word agree.

## Assessment Factor (2026-10-25)

Supersedes D2. Every assessment has a Factor from 0.1 to 10, default 1×. The course % multiplies points earned and possible by it; competencies count it that many times.

### The factored score (2026-11-18)

The score as entered stays the only score; the factored one (20 / 24) is display only. Students see it only if the teacher turns it on per assessment.

## Rubric criteria score on their own (2026-10-29)

Each criterion keeps its own score and is evidence for every competency it feeds. Disagreeing criteria show the lowest, striped.

## A competency's mark on mixed rubric criteria, on reports (2026-11-03)

Colin: report blocks and Generate "follow the gradebook's lowest-when-mixed mark (tagMarksByAssessment), not the average." Start of Term still counts each criterion alone.

## Counts As by step (2026-10-29)

Colin: "3+ should be 86." Counts As has a box for every step. BC Letter Bands: 4 = 100, 4− = 92, 3+ = 86, 3 = 80, 3− = 73, 2+ = 67, 2 = 63, 2− = 55, 1+ = 50, 1 = 45. New grade 10–12 classes start on it.

## Category calculation (2026-10-29)

Each category's Calculation is Total Points (default) or Average of Percentages, which averages each assessment's percent, counted its Factor times; points work too (Colin). A change after a term ended asks first.

## A rubric piece's % (2026-11-03)

Colin: a rubric piece "uses the same math as its category". Its % is its criteria's percents by weight. Its level is unchanged.

## Proficiency percents (2026-10-29)

Supersedes D3. Each proficiency has a Counts As percent per class, default level ÷ 4. Each must exceed the one below. A change after a term ended asks first.

## Points work's level (2026-11-01)

Colin: the table decides. A points or Complete/Incomplete piece's level is where its % falls on the class's Points to Proficiency table. Its % is unchanged.

## Where DIBELS is offered (2026-11-02)

Offered in Social Studies 8 and every English Language Arts course, grades 8 to 12. Every grade uses the Grade 8 goals (Colin). Stored work is untouched.

## Each Course Counts Equally (2026-11-02)

A Grading tab switch, default off: each course rolls up alone, then courses are averaged. Proficiency only; asks first.

## Folders Count as One (2026-11-02)

A Grading tab switch, default on, with a per-folder switch. Off, the overall is the plain mean of competencies. Changes ask first. Reports print as graded (Colin).

## The BC curriculum bank (2026-11-02)

Rebuilt from the Ministry's files.

1. **The Ministry's words, copied by script.**
2. **Folders, codes and names by rule.** Codes are frozen once published.
3. **I Can statements written ahead of time, approved by Colin.** **The app makes no AI calls.**
4. **New classes import from the bank; old classes change only by Re-link.**
5. **The card shows where a competency comes from.**
6. **Keeping it current.** Re-fetch each June.
7. **Comment phrases, next steps and proficiency descriptors are data.**
8. **No shared sentence names a competency by its label** (Colin).
9. **The strength says where the student is now** (Colin).
10. **The best piece names the skill it shows; one sentence per skill** (Colin).
11. **Progress in levels** (Colin), only where level words show.
12. **The Core Competencies' descriptions are in the bank.**

## Staying signed in (2026-11-02)

Colin: teachers aren't on shared computers. No idle sign-out. Sign Out ends this device's session only.

## A category on every assessment (2026-11-01)

Colin chose option A.

1. **In a class with at least one category, scored work can't be saved without one.** Nothing is chosen for the teacher.
2. **DIBELS work needs no category.**
3. **A class with no categories is unchanged.**
4. **Work saved before the rule is marked "Needs a Category".**
5. The phone can't create assignments.

## New class defaults (2026-10-25)

Grades 8–9: Proficiency, Emerging First, Mean. Grades 10–12: Letter, Extending First, Mean.

## Product shape (2026-10-17)

- **Teacher-only.** No student or parent logins. A class can turn on My Learning.
- **Flat learning map:** one section per competency.
- **Demo Mode is the only sample data.**
- **Manual archive; delete only after archive; soft delete with a 30-day purge.**
- **Under 50% is IE (Insufficient Evidence) until the course ends, then F** (Colin, BC policy). Letter cutoffs are the fixed BC scale.
- **Overrides are per competency with a required reason.**
- **No LMS features.** _Submission superseded by "Student page build answers" 1._
- **Students are removed by withdrawal, not deletion.** Permanent delete is a second step from Withdrawn, with no Undo.
- **Sync failures show only on the sync dot.**
- **Plain language in the UI.**

## The teacher's student page tabs (2026-11-11)

Colin chose Folder Tabs.

1. **Six equal folder tabs on the panel they open.**
2. **A badge replaces the figure only when something needs the teacher.**
3. **No grey line under a panel's heading** ("this type of grey text is annoying").

## Student voice (2026-10-17)

1. **Two forms:** a core competency reflection and a curricular self-assessment, each under ten minutes.
2. **Codes:** single-use, hashed, per questionnaire, plus a birthday, student number or password check. _Superseded by Student cards._
3. **Previous answers** show for the repeated questions only.
4. **Repeated questions:** "What am I good at as a learner?" · "What is hard for me right now?" · "What do I want to get better at, and how?"
5. **English first;** translations as data.
6. **Interview answers are observations.**
7. **The teacher's term questionnaire stays as is** until phase 5.
8. **Backend:** no anon-callable functions; one Edge Function in `ca-central-1`.
9. **UI:** the student page reuses the phone app's styles.

## Student cards (2026-11-07)

Colin: "one card per term."

1. **One card per student per term.** _Now the course; see "Grades, photos and sign-in on the student page" 9._
2. **The identity check stays as it is today:** birthday or student number, or the card's password. _Locks changed; see "Student page build rulings" 1._
3. **Teachers print cards**, and can Unlock or Reissue.
4. **Single-use slips stay only for one-offs.**

## My Learning on the student page (2026-11-07)

1. **The student page can show My Learning** (Colin), per class, off by default.
2. **This reverses two earlier lines for a class that turns it on:** "no grades" and "not a portal".
3. **Only returned work counts.**
4. **Grades as shown**, from calc.js, as proficiencies.
5. **Next steps come from the comment bank; I Can statements from the curriculum bank.**
6. **No class averages and no comparisons.**
7. **Preview as Student shows exactly what one student sees.**

## Grades, photos and sign-in on the student page (2026-11-08)

Colin's calls. Every grade is Draft or Returned, from calc.js.

1. **Return Grades defaults to When I Return Them**, per class.
2. **Scores entered before Draft and Returned ship become Returned.**
3. **Printing progress reports with drafts asks first.**
4. **Mark Up shows to students when the work is returned.**
5. **Keep Photos Until defaults to End of Year.** _Replaced by "Photos stay with the class"._
6. **No second copy of submitted photos.**
7. **Supabase's spend cap goes off before photo submissions launch.**
8. **Photos and PDFs only.** _PDF part superseded by "Student page build answers" 2._
9. **A student card lasts the course by default.**
10. **A graded revision's new grade replaces the old one** when returned; needs Colin's review.
11. **"Followed it" is the student's word.**
12. **The student page's tab is Questionnaires.**
13. **Cards, built account-ready.**

## Student page build answers (2026-11-09)

1. **Students can send their work:** photos and PDFs, for work set to take it. Supersedes Product shape's "no assignment submission".
2. **A PDF becomes pages:** JPEGs made in the browser; the PDF is not kept. Supersedes Grades, photos and sign-in 8's PDF part.
3. **A changed grade waits with the old one showing** under When I Return Them.
4. **Missing, Excused and Late are never drafts.** _See evening rulings 13._
5. **Existing classes start on As Soon As I Save** until the teacher opens the setting; new classes start on When I Return Them.
6. **Which grades each screen uses.** What students or families read: returned only. Teacher views: all work, drafts marked.
7. **Cards.** A device stays signed in until midnight or Done; a card can send 20 times an hour. _The first sentence (the teacher can see a card's code again) is superseded by "Card codes the database cannot read"._
8. **Keep Photos Until is per class only.** Backups leave photos out and say so.
9. **Migrations are tested locally only,** on the throwaway Postgres harness.
10. **The MyEd extension is not in this build.**
11. **The old score RPCs keep no idempotency key** (`upsert_score`, `upsert_tag_score`, `upsert_rubric_score`, `save_score_comment`, `set_score_status`, `clear_score`, `set_rubric_check`): each overwrites one cell, so a retry is safe. Every new write RPC takes `p_idempotency_key`.

## Student page build rulings (2026-11-09, evening)

**Cards and sign-in**

1. **Five wrong tries in a row lock a card; a right answer resets the count.** So do 15 in any 7 days.
2. **A card scanned from the start screen starts fresh.** Only Add Another Card joins a session.
3. **Cards have a per-address guessing limit only: 300 wrong codes in 15 minutes.**
4. **A card that won't open says why.**
5. **A new slip avoids every live card code,** and the reverse.
6. **With no reporting dates, a card lasts until June 30** of its school year.
7. **The card screens' wording is approved as built.**

**Draft and Returned**

8. **Leaving When I Return Them returns the waiting drafts,** after asking.
9. **Under As Soon As I Save, a changed grade is marked Updated only if the student had opened the earlier one.**
10. **A cleared grade, once returned, shows no result.**
11. **A Note for the Report prints only once that piece's grade has been returned.** _Sharpened by night ruling 2._
12. **Duplicate Class copies the original's Return Grades choice;** its Student Page starts off.
13. **Missing wins at once:** a returned grade on a Missing piece stops counting and showing, with no Return. Grade math.
14. **Section overrides count at once,** with no Draft state, even with no scored work under them.
15. **DIBELS numbers show at once.**
16. **An assessment with no assigned date shows on the student's list as soon as it exists.**

**Photos**

17. **Nothing is handed in until every page is up.**
18. **A PDF can have 20 pages at most.** _Widened by "Add Work for the Class (2026-11-17)" 7._

**The server checks wait for the client.** Two new server refusals wait until the client stops sending those writes.

## Student page build rulings (2026-11-10)

From this day Colin decides each question from an expert-backed recommendation.

1. **Missing wins everywhere,** the gradebook included.
2. **Only what a piece measures now counts.** A level on a removed competency or criterion is kept but counts nowhere; removal warns first.
3. **When two pieces share a date, the one made later counts later.** Ties fall to id.
4. **Undated work is dated once, then left alone,** so a draft cannot move a returned grade's place.
5. **The phone gets an Undo** after a clear.
6. **The rubric handout prints returned grades only, and asks** when the piece is a draft.
7. **The first migration batch (PR 966) is applied as verified,** its ownership helpers rewritten in PL/pgSQL for speed.
8. **Three stronger measures are built now, each its own migration:** `pg_temp` last in every security-definer search path; score rows carry their class; the sync row is taken once at commit.
9. _Superseded by "Card codes the database cannot read"._
10. **When a student opens a returned piece is recorded for the student's own page only,** to mark Updated. Teachers don't see it.

## Student page build rulings (2026-11-10, later)

1. **A Return that reaches past the student on screen asks first,** naming who.
2. **Counts are students, and they match who is returned.**
3. **On the phone, Return and Next goes to the next student in the strip.**
4. **The page signs itself out after 15 minutes with no activity.**
5. **"Opened" means the row was on screen:** 60% in view for 0.6 seconds.
6. **Any card that is recognised signs the last student out,** even one that won't open.
7. **A piece switched to DIBELS and back keeps its returned grades.**

## Card codes the database cannot read (2026-11-10)

Supersedes "Student page build answers (2026-11-09)" 7's first sentence and "Student page build rulings (2026-11-10)" 9. The key, `STUDENT_CARD_KEY`, lives only in the edge functions.

1. **The database stores no card code or card password it can read back** (Colin: "yes, i would like the stronger fix to be built now rather than deferred"). The database keeps keyed tags.
2. **Slips get the same fix next, as their own change.** Done; old readable slip data removed 2026-11-24.
3. **A card code is eight characters** (`K7M4-QX2P`); a slip stays six, so length tells them apart.
4. **Colin keeps a copy of the key in his password manager.** No assistant sees it.
5. **A replaced card says so:** "This card has been replaced. Ask your teacher for your new card."
6. **A card number tells a student's cards apart,** never part of the code.
7. **A card password is the card's own,** kept as a tag.
8. **Print All, with the same codes, cannot exist.** It is New Codes for This Class.
9. **No code is shown on a teacher's screen.** Print Again works for ten minutes at most.
10. **Colin's test class loses its 30 cards.**
11. **"A new slip avoids every live card code" now holds by length.**
12. **The privacy page changes** to say only a keyed fingerprint is kept.
13. **The key, then both functions, then the migration, then the release,** each on Colin's OK.

The costs Colin accepted:

14. One more migration, reviewed under project rule 2.
15. A reprint makes a new code and stops the old card.
16. A code cannot be looked up after it is made.
17. His test class's 30 cards are replaced.
18. Losing the key without the copy stops every card until new codes are made.
19. Backups from before the migration still hold the 30 old codes.

## Student page build rulings (2026-11-10, night)

1. **A pull request that is green and through its review merges without asking him again.** Not migrations or releases.
2. **A Note for the Report waits with its grade:** a regrade's note reaches reports only when the regrade is returned. Replaces evening ruling 11.
3. **"Keep all grades."** The teacher's student page, Overview included, reads drafts too; the student's own page stays returned only.
4. **The redesign is paused after its first slice.**
5. **Approved as built**, each by Colin on Nov 10: the wording in PRs 988 to 1016.
6. The card key, functions and migration were applied in the order "Card codes the database cannot read" 13 sets. What was applied and deployed that night included setting `STUDENT_SUBMIT_IP_KEY`.

## Student page build rulings (2026-11-10, late night)

1. **One private bucket, JPEG pages only, 2 MB a page.**
2. **"Started grading" means the piece has a draft or returned grade, or an Overall Comment, for that student.** Then no Unsend or Replace.
3. **A student may send work for a piece that already has a grade.** It locks at once.
4. **After the Due Date starts at Keep Accepting;** late work is marked Late.
5. **Deleting an assessment, permanently deleting a student, and the 30-day class purge delete that work's photos too. A deleted photo cannot come back.**
6. **A teacher can delete one student's submission and its photos.**
7. **A submission holds 30 pages at most. Copy Assessment, Duplicate Class and Restore do not copy the Student Work setting.**
8. **Nobody, the teacher included, can open a photo a student unsent or never finished sending.**
9. **A student's Unsend or Replace removes only the student's own pages.**
10. **A send can be finished for two hours from its first start, never longer.**
11. **"Yes, I approve the migration." Then, asked which: "Both."**
    - (a) **The page-fields migration (S4-M1, PR 1032)** (reviewed).
    - (b) **Batch B (PR 1024)**, unless review changes what it does or deletes.
12. **"good, make sure everything merges on green."**
13. **"I'm heading to bed. keep an eye on usage, but continue on and finish all of the slices if possible."**
14. **"I approve a standing OK to migrate changes, except anything that touches current student data for Karen or Colin."** Read as: reviewed, rehearsed, and changing no existing student row or function that writes one.
15. **"Let's pause the myed integration work but not anything else."**
16. **"Let's definitely relax the one pr per change rule."** For the student page build only; migrations and grade math stay separate.
17. **A fresh orchestrator session takes over from the long one.**
18. **On small choices, the recommendation stands** if easy to reverse; deletes, privacy and grades are asked first.
19. **One sitting a day for what only Colin can release.**
20. **"Approve them and I'll modify them later":** the privacy page and photo warnings, as drafted.
21. **PR 1025 (assignment cards and All Assignments), approved as built.**

### Waiting for Colin (as of Nov 11 morning)

A snapshot of questions open that morning, not kept up to date; later sections record the answers.

## Phone-report birthday tries (2026-11-03)

1. **Phone reports keep the session and 15-minute limits, with no lifetime lock** (Colin: "keep as is").
2. `privacy.html` says so.

## Reports on phones are read-only (2026-11-07)

Colin: "it's a report."

1. **No reply.** The student opens and reads it; nothing sends.
2. A reflection on the report may come back later as its own thing.
3. The reply questionnaire is dropped.

## Year-to-date grading (2026-11-03)

1. **A report's grade is the year to date as of the report's end date.**
2. **The term picker comes off the gradebook, dashboard and student page.**
3. **Missing Work lists anything still Missing up to the report's end date, whatever term it was assigned in.**
4. **Growth compares year-to-date grades** at each report's end.
5. **Progress in One Area compares with the last report** when there is one, else Start of Term.
6. **Generate's next step needs 2 scored pieces on a competency, counted year to date.**
7. **Generate's growth follows Growth Since Last Report.**
8. **A score whose assessment was deleted counts the same everywhere.**
9. **Kept as they were:** attendance, comments, self-assessments, letterhead dates.

## Reporting periods (2026-10-17)

1. **A class has up to six reporting terms**; Term N is Report N.
2. **A report's grade is the year to date as of its term's end date** (2026-11-03), not only the work dated inside the term (Colin). Undated work counts.
3. **The gradebook, dashboard and student page always show the year so far** (2026-11-03).
4. **A competency override applies from its date on;** an undated one applies to every report.
5. **No overlap, no gaps required.**
6. **Duplicate Class does not copy terms.**
7. **Mobile grades stay all-time.**
8. **Surrey secondary schools' reporting periods are built in.** **Grandview Heights Secondary is the default.** Refresh each August.
9. **A class runs Full year, Semester 1 or Semester 2** (2026-10-19) and **keeps the school's numbers.**

## Your own reporting dates (2026-11-17)

Colin: "There should be a 'create new' option that's obvious and easy to set up."

1. **Create New sits beside the school menu**, **Dates From**.
2. **Create New starts from a copy of the class's dates;** **Start With** offers layouts.
3. **No saved-sets table and no migration.** **Also Use In** copies dates to other classes, superseding Reporting periods 6 for that case only.
4. **The row with a problem says so,** and Save stays off.
5. **A year strip under the rows** draws the terms.
6. **Saved reports follow their report number, not their dates.** Nothing is deleted.

## One assessment in several classes (2026-10-18)

1. **Each section stays its own class.**
2. **"Also add to" on the assessment form** copies it on save.
3. **"Set dates per class."**
4. **Matched by name in the other class:** category, competencies, rubric, module. Nothing is dropped unseen.
5. **"Add from another class"** copies later.
6. **Copies are linked, not synced.** Editing one offers to update the others' shared fields. Scores never move.
7. **A duplicate inside the same class is not a linked copy.**
8. **The form's Classes row** shows classes as chips.
9. **Linked copies are visible where the teacher works.**

## Standard rubrics' words, Share on reminders, no descriptor bar (2026-11-18)

**Show Level Words** in a Standard rubric's ⋯ menu shows its wording. **The descriptor bar is gone.** **Share** on a reminder uses the device's share sheet; nothing is sent from FullVision.

## Assignments: Grade and Bulk Edit (2026-11-18)

Colin: "List is confusing- this should be Grade and Bulk Edit." Only the words change.

## Add From Another Class, the dialog (2026-11-17)

The council's calls; Colin can reverse any.

1. **The name is Add From Another Class.**
2. **The class to copy from is a row of chips, not a drop-down.**
3. **Rows are columns: Title, Category, Scoring, Date Assigned,** newest first.
4. **Search, and a Category and a Module picker.**
5. **Select All ticks what is shown.**
6. **The button counts: "Add 3".**
7. **A piece this class already has cannot be ticked.**
8. **New: a piece whose title this class already has, unlinked, says Same Title Here;** Select All skips it.
9. **A Draft shows its Draft chip.**
10. **Keys:** arrows, Space and Escape.
11. **Not changed:** what is copied, links and dates.

## Copying a class's grading setup (2026-10-18)

1. **One dialog, two directions.**
2. **What copies:** grading system, categories, method, Points and Proficiency, rounding, Rubric Levels, late policy. Not terms.
3. **Categories match by name.** The teacher chooses where orphaned work goes (Colin: "Make me choose").
4. **A source with no categories never clears the target's.**
5. **A review step lists every change per class.**
6. **Copies are not linked** and scores are never touched.
7. **Signed in, removed categories with work stay at 0% until the work has moved.**
8. **Duplicate Class copies categories and weights too,** not terms, rubrics or assessments. _Starters: see "Sentence starters belong to the teacher"._

## Editing a rubric that already has scores (2026-10-18)

1. **Nothing is locked.**
2. **Removing a criterion that has scores asks first.**
3. **Changing a scored criterion's top value shows a note.**
4. **The rubric list closes when the editor opens from it.**

## Graded rubric handouts (2026-10-18)

1. **Descriptors stay off the scoring grid;** they belong on the handout.
2. **The handout is the feedback:** descriptors, chosen level, comments, overall proficiency. Black and white.
3. **Three layouts:** full, half and quarter sheet.
4. **One comment per criterion.**
5. **Unscored students print a blank rubric.**
6. **Every proficiency assessment prints one,** from the teacher's wording, the bank's, or the BC scale's. Never empty boxes.
7. **The assignment's Description can print with its rubric** (2026-11-27).

## One rubric in several classes (2026-10-18)

1. **Rubrics stay per class.**
2. **Copy on demand.**
3. **Competencies are matched by name.**
4. **A same-named rubric in the target is never replaced.**
5. **Copies are independent.**

## Linked rubric copies (2026-10-18)

1. **Copies share `rubric.copy_group`.**
2. **Saving a rubric that has copies offers "Update the other classes too?"**
3. **A scored criterion is never removed from a copy by that offer** unless ticked.
4. **The Rubric Bank shows "Also in …" on a linked rubric.**

## A criterion from a competency (2026-10-18)

1. **"+ From competency" in the rubric editor** makes linked criteria with drafted descriptors.
2. **The draft is deterministic and needs no backend,** from I-can statements and the BC scale's words.
3. **"Draft from …" beside Level descriptors.**
4. **The criterion comment is a labelled button under the criterion's name** (2026-11-06).
5. **A teacher's own wording carries to the next draft** in any class.
6. **No AI rewrite of descriptors.**

## Observations (2026-10-18)

1. **Tags are stored as `observation.dims text[]`.**
2. **The feed's default is a card list.**
3. **Capture is roster-first, with one chip strip on every surface,** with `@name`, `#tag`, `!type`, `/starter`. _Starters: see "Sentence starters belong to the teacher"._
4. **The dashboard has one Observations card.** _Removed: see "Observations off the Dashboard"._
5. **An observation can link to a learning-map competency** (`observation_tag`) **with an optional level** that never counts. _Level removed 2026-12-06 (decisions/2026-12-06-no-level-on-observations.md)._
6. **The student page gets one Evidence panel.**
7. **Text pills replace emoji. Enter sends. Delete shows an Undo toast. Cards show "Quoted in Report N". A concern observation offers to flag the student.**
8. **No dictation and no photo attachments this round.**
9. **Not decided:** one server row per multi-student capture.
10. **Observation cards use FullVision's own vocabulary** (2026-10-19). **The sticky-note view is gone.**
11. **The edit window is the same white card.** **Nothing is written until Save.**
12. **The capture strip** resets after Add (Colin: "after writing a comment, it should reset"). **The phone has one form.**
13. **A fourth type, Note.** **Note is neutral:** never a strength.

## Class dashboard (2026-10-26)

1. **A top bar of three cells:** Class Average, Missing and Late, Upcoming Birthdays.
2. **Needs Attention replaces Who Needs Help and the Missing and Late list.**
3. **Curricular Competencies is a thin bar per competency.**
4. **Core Competencies is a list.**
5. **Layout:** top bar, Needs Attention, Observations, Students.
6. **Student cards are smaller.**

## Sentence starters belong to the teacher (2026-10-22)

Replaces Observations 3's per-class bank.

1. **One list per teacher, used in every class.**
2. **Existing banks merge.** **Custom tags are dropped from starters.**
3. **Times Used** orders the menus.
4. **Save as Starter.**

## Count only the most recent scores (2026-10-22)

1. **A class can count only each competency's last N scored entries.**
2. **The last N by date, before the category split.**
3. **It is grade math.** The course % doesn't use it.

## Class Averages and statuses (2026-10-22)

1. **One rule, in `calc.js`:** `classColumnAverage`.
2. **A status counts as it does in the student's own grade for that work.** Points: Excused out, NS 0. Proficiency: both no evidence.
3. **A criterion column averages every competency it feeds.**
4. **The NS mark says how it counts** (Colin: "Say both").
5. **The CSV export prints what the Scores view shows.**
6. **Level averages follow the class's grading style.** Amended by 7.
7. **Missing follows the class's grading style** (Colin: "work labelled as Missing by the teacher count as zero in grade/percent courses, and in proficiency courses as "no evidence" which is the equivalent"). Letter: 0 in the % and every level average. Proficiency: no evidence. Both: "0 in the %, no evidence in levels". Competency proficiency and folders leave Missing out everywhere.

## Buttons and breadcrumbs (2026-10-19)

1. **One primary action per screen; navigation and settings are secondary.**
2. **Screens under the dashboard keep "Dashboard" lit in the top nav** and show a breadcrumb.
3. **No page titles on the five top-level pages.**

## Text size and casing (2026-10-19)

1. **12 px minimum on screen, 14 px body text.**
2. **Title Case for labels, headings, buttons, tabs and menu options.** Supersedes Product shape's "sentence case".
3. **No uppercase or monospace labels.**

## Report forms (2026-10-20)

1. **A class has one report form.**
2. **Blocks are fixed or flowing.** _Replaced in part by 13._
3. **A flowing block has reserved room and a rule.** _Replaced in part by 13._
4. **A form is a sheet.** _Replaced in part by 13._
5. **The Parent / Guardian Response and the student reflection keep their wording.** Colin wrote them.
6. **Levels print as dots and a word,** in black.
7. **The letterhead names the school, class and block, the report by its school name ("Nov Report Card"), the term dates, the teacher and the student number.**
8. **Page Studio is the Progress Reports screen.** _Replaced by 13._
9. **Printing saves a copy;** a reprint uses it. No "Issue" step or word.
10. **Sending a report emails a link, not the report,** opt-in, after the district's position is checked.
11. **Plain labels.**
12. **Attendance and dispositions print as the teacher entered them, in one vocabulary:** Rarely · Sometimes · Usually · Consistently.
13. **Front and Back, in rows** (2026-10-27). Colin: "most of the functionality of this page doesn't work… teachers are really frustrated." Sides of rows; overflow goes to a Continued side.

## Assignment Grades leaves out work not yet due (2026-11-03)

Colin: "Assignment Grades on This Term leaves out work dated after today, like Year to Date and Last 10."

## Term Questionnaire (2026-10-28)

14. **The questionnaire is rebuilt around the comment.** One student per screen, the Teacher Comment pinned at right. **Generate** builds a draft from bank sentences; no model writes one (Colin: "there must be a generate button and a large, high-quality bank"). Six work habits, Rarely to Consistently, replace the disposition pills; a draft describes what the student does, never a rating word (2026-11-04). Nothing blocks printing.

15. **The best piece backs up the strength** (2026-11-02). Of pieces tied at the top mark, the best piece is one on the strongest competency, then the higher mark, then the newest.

16. **Never block a teacher's own choice** (Colin, 2026-11-02: "don't block users from custom actions like that"). Anything the teacher picks or writes goes in; Browse Sentences' Use adds without replacing.

17. **No length limit on a comment** (2026-11-02). No style warnings (Colin: "this isn't a babysitting app"); only for what is untrue or required.

## Competencies scoring (2026-11-03)

Scoring gets a fourth choice, Competencies: each tagged competency scored Emerging to Extending, no rubric. Grade math is unchanged. It needs one tagged competency; offered only in a class with competencies.

## Term Questionnaire: At a Glance and Observations (2026-11-03)

18. **At a Glance sets up the comment.** Strongest, Next step and Biggest change; Best piece, Missing and Late; levels through `formatLevel`.
19. **Counting is the comment's: the year to date as of the report's end** (Year-to-date grading). The earlier report's end is a marker, never a filter.
20. **An Observations card and a drawer.** Read-only; nothing on it feeds Generate. Its drawer covers the left column only.
21. **The right column stays in view** while the left scrolls. Reports are desktop only (Colin, Nov 3).

## Attendance when an earlier report is blank (2026-11-03)

Colin: "Year total, no 'this term'." When the earlier report's attendance is blank, Generate states the year total and the printout heads it "Year to Date" (the fixer's call; Colin can reverse it).

## One Print Box (2026-11-29)

1. **One layout.** Preview left, settings right, Print last at bottom right naming the pages; at most 960 × 720 to fit a school Dell.
2. **Four sections, always in this order:** What to Print, Students, Page, Include; each only when it has a choice.
3. **Three controls.** Menu, segmented switch, on/off switch; no explaining lines.
4. **Which Students starts on what the teacher was looking at.**
5. **Student Cards and DIBELS' Print Class Sheet stay as they are:** nothing to choose, and a card's code never shows on screen.

## Printed class grade sheet (2026-10-20)

1. **Print Grades on the Gradebook toolbar** opens the dialog.
2. **Landscape only, Letter or Legal, 0.4 in margins.** Replaced by 8. Paper is remembered per class, shared with Reports.
3. **The sheet:** replaced by 8 and 9.
4. **Cells print what the Scores view shows,** through `assessmentCellValue` in `calc.js`.
5. **A term is the year to date as of its end** (2026-11-03). Custom Dates picks columns only, with no Final Grade.
6. **Pages are counted, not measured.** The dialog's count is the printed count.
7. **Black and white, labels and numbers only.**
8. **Portrait, filled, laid out like MyEd's class list** (Colin: "it should be portrait, and fill the page").
9. **Assignments only** (Colin: "Teachers only need the assignments"). No category or overall grades; the Class Average row stays.
10. **Final Grade, and names or numbers.** Amends 9: a Final Grade column through `studentGradeSummary`; names, numbers or both.
11. **True Letter and Legal paper.** The print rule names the paper.
12. **Blank Grid.** Replaced by 14.
13. **The dialog is a preview beside a settings list.** Now drawn in One Print Box (2026-11-29).
14. **Blank Gradebook and Attendance** (2026-10-21). Replaces 12. Blank score boxes, or school days Monday to Friday. Scores is Proficiency, Percentages or Points, opening on the grading style.

## Assignment feedback (2026-11-01)

1. **One comment on a piece of work: the Overall Comment** (Colin: "why are there two places to enter feedback for one assignment?"). It is what prints.
2. **Observations are a separate record,** never the work's comment.
3. **Nothing printed changes.** Observations that printed as feedback were copied into empty Overall Comments.

## Set Everyone To (2026-11-03)

1. **It sets only cells with no score yet.** Missing and Excused are left out; Late students are set.
2. **It asks first, with the count.** An exception to Undo-over-confirm.
3. **An easy Undo** restores exactly the cells it set; a cell rescored since keeps its score.

## Gradebook sweep (2026-11-01)

1. **A click never changes a score.** It opens the grader. On points work 0 is a score; Delete clears.
2. **Late shows in the gradebook** as a small L.
3. **Rubrics by Criterion is the Competencies view's default.**
4. **The keyboard works in both views.** The selected cell keeps the keyboard focus through redraws, the grader and the menu.
5. **One Newest First switch for both views, on by default.**

## Class backups (2026-11-01)

1. **A restore is always a new class,** with fresh ids, so it never overwrites one.
2. **The button sits beside New Class** (Colin): it makes a class.
3. **A student already in another of the teacher's classes keeps one record,** matched on student number.
4. **Everything the file holds comes back.**
5. **One request, offline-safe.** A refusal removes the class and tells the teacher; it is a failed restore, not a sync problem.

## Class Settings (2026-11-05)

"Class Management" read as behaviour management, so the screen is **Class Settings** everywhere. Addresses and code names stay.

## Browser tests on every pull request (2026-11-05)

1. **Four workers per runner on CI.**
2. **Four shards, every fourth test location each.**
3. **The e2e job runs on every pull request.** Made a required check by "Browser tests required before a merge".
4. **The repo stays public** (Colin): Actions minutes are free.

## Browser tests required before a merge (2026-11-25)

1. **The browser tests run on every pull request and must pass before it merges,** and again on main.
2. **A test that fails at random is set aside, not chased:** `@flaky`, with an issue.
3. **A test that depends on timing also runs on a slowed CPU.**
4. **A release ships a commit whose browser run passed.**
5. **Not done: GitHub's merge queue.** It needs an organization; Colin's call.

## Dashboard cards (2026-11-05)

1. **A student card's strip is one chip per folder (or competency), with its code.**
2. **A card's views sit behind a view menu beside its title.** No explanatory footers.
3. **Clicking a competency filters the page instead of leaving it.**
4. **Students' self-ratings never use the level colours.**
5. **Motion only where something moved.**
6. **One PR for the whole batch** (Colin), to save Netlify credits.
7. **Needs Attention is gone** (Colin: "it wasn't useful for users").

## Class Results (2026-11-06)

1. **No designation-group statistics** (Colin). No statistic compares ELL or any designation with others.
2. **A hover card and a panel** (Colin) on the Class Average.
3. **One layout per scoring mode** (Colin).
4. **Students count as the Class Average counts them;** every figure from `calc.js`.
5. **Colour means a proficiency level, nothing else** (Colin).
6. **Other Classes uses the link copies already carry.** A Duplicate is new work.
7. **One pull request, one merge,** for Netlify credits.

## Releases from the production branch (2026-11-06)

Netlify credits ran short when every merge deployed.

1. **Netlify deploys the `production` branch, not `main`** (Colin).
2. **A release is one pull request from `main` into `production`,** when Colin says.
3. Only `production` builds; no other branch deploys.

## Download All My Data (2026-11-06)

1. **One button, one file:** an Excel workbook of every class and all the writing, so no teacher is trapped (Colin).
2. **Grades as shown,** through `calc.js`.
3. **Organized, if dense.** No internal ids.
4. **Read-only.** Restoring a class is Class Backup's job.
5. **Withdrawn students** are on the Summary, marked.
6. **ExcelJS** writes it, loaded on click. A test fails when a per-class reader is left out.

## Class settings on two computers (2026-11-10)

1. **The server holds the one true copy of a class's settings** (Colin).
2. **A device's copy is a working cache: it gives way to the server's on every load** (Colin).
3. **A save sends only what the teacher changed** (Colin).
4. **A stale Save Categories is checked in the browser** (Colin) and not saved over another device's change.
5. **A settings save the older app left waiting is discarded on any difference** (Colin). An old offline change may be lost; accepted. **Before each release, every computer opens the app online and waits for a green sync dot.**
6. **Display preferences kept on one device follow in a later pull request** (Colin).
7. **A category save that waits says why** (Colin, 2026-11-24): an expired sign-in or another tab. Kept category edits are never purged.

## Handouts and Links (2026-11-11)

1. **A teacher can attach a handout and links to an assessment.** This narrows Product shape's "no content pages".
2. **A handout is a PDF of up to 20 pages** (Colin), stored as pages; Keep Photos Until never deletes them.
3. **A link is any http or https address.**
4. **At most 50 handouts and links on one assessment.** Colin has not ruled on it.
5. **Open:** whether copies and restores carry them.

**Handout files (2026-11-17).**

6. **+ Add a PDF is + Add a File:** also HTML, text and EPUB, 20 MB each.
7. **A web page is chosen together with its pictures.**
8. **A web page runs, sealed,** in its own origin. **Nothing in a handout loads from the internet** (Colin). **Nothing in a handout can open a window.**
9. **A text file shows as text.** **An EPUB opens in pages**, sealed, with **Save to Phone**.
10. **Files are in a bucket of their own,** private, in Canada.
11. **Preview as Student opens a file the way the student page does.**

## One Report (2026-11-12)

Colin: "retire the 'custom' report ... and roll features into the 'quick report'".

- **One list of parts,** switched on, in print order; the starting points are Setups. Replaces Report forms 8.
- **Switches, not ticks** (Colin: "i don't love checkboxes").
- **Order is set in the panel** (Colin: "simplified is better").
- **Parts flow** to the next page, "(continued)", so no whitespace is wasted. Colin dropped the tear-off rule.
- **Teachers choose what is listed and can leave any row off.** It never changes a grade; no note prints (Colin: "No note").
- **A change can be for one student.** Replaces Report forms 1.
- **Teachers can reword the student reflections and the Parent / Guardian Response**, per class (Colin: "Per class only"). Replaces Report forms 5 for a teacher's own edits.
- **Core Competencies** may print in the student's words or as a blank form. The teacher never rates them (Colin, 2026-11-12).
- **The Teacher Comment can be edited where it prints,** asks to save, and saves to the Term Questionnaire.
- **Saved reports are read, never rewritten.**
- **Letter and Legal** stay.

## One Report is the Progress Reports screen (2026-11-13)

1. **One Report is the Progress Reports screen for every teacher.** Replaces Report forms 8.
2. **The template library is removed;** no teacher had saved one. Tables stay.
3. **Saved report settings are read, never rewritten.**
4. **What a class that used the old screens now sees:** its parts in the same order, flowing.
5. **Kept for what was already printed or saved.**
6. **The Term Questionnaire's "Where This Information Comes From" lists One Report's parts.**

## Reporting polish (2026-11-13)

1. **The top tab is Reporting.** The address stays `/reports`.
2. **Assignment Grades and Missing Work are the Assessments part** (Colin). One List prints as before ("i don't want that to change"); Only Missing Work lists every missing piece.
3. **Ways to Support at Home is removed.**
4. **Every part prints as the Assessments list does.**
5. **Work Habits explains itself to a family.** **Student Self-Assessment** adds circles on paper; nothing stored.
6. **The two student reflections print as forms.**
7. **Print Reports** is the second tab's name.
8. **Sent to Phones is removed** (Colin: "students have a live app that has replaced this functionality").

## The Student Page switch is in every class's Class Settings (2026-11-13)

Colin: "there should be no hidden option ... Even if it is 'off' switched by default."

1. **Every class has the Student Page tab in Class Settings, for every teacher.**
2. **The switch is still off for every class until its teacher turns it on.**
3. **Turning it on and off works as it did at the build address.**

## The desktop app on an iPad held upright (2026-11-14)

Colin: "i don't want the desktop app changed. it's perfect."

1. **An iPad still gets the desktop app**, with a touch layer (`html.fv-tablet`).
2. **Every iPad rule is in `teacher/tablet.css`**, upright only.
3. **What it does upright:** the grader fills the screen, Help slides over, toolbars wrap.
4. **`e2e/ipad-portrait.spec.js` keeps it so.**

## The grader with Mark Up built in (2026-11-29)

1. **One frame,** one top bar.
2. **Mark Up in place:** tools slide down; the teacher draws where they are reading.
3. **The handle replaces Focus on Work,** with large and small rubric sizes (Colin: "the full sized view needs to be able to hold the wording"). Codes only where a name won't fit.
4. **The To Grade menu** replaces the strip of initials.
5. **Wording.** Fit Width, Whole Page and Side by Side.
6. **Defaults kept per device.**
7. **No Suggested line on the grader's cards.**
8. **The foot is one row,** with Return & Next.
9. **Motion.** 180 ms glides, none under Reduce Motion; "no bounce for anything" (Colin).
10. **Drag the rubric's edge, Beside or Over** (Colin), kept per device.
11. **Checklists at any width.**
12. **Menus have their icons** (Colin).
13. **The Overall Comment is one line at rest** (Colin).
14. **The Hand** (Colin): moves the work; on an iPad, once a Pencil marks, a finger is the Hand.
15. **Level words in the grader** (Colin) on a wide Standard rubric. The level reads its name alone, its − or + shown pressed (Colin: "leave it just as the proficiency"). Replaces the sign in the label in 3.

## The student page from the student's side (2026-11-14)

1. **Three tabs: Assignments, My Learning, Reflections.** No Reports tab ("students can look at the app themselves"); replaces "Reporting polish" 8 for the card page.
2. **Reflections is the tab's name** (Colin). Itself replaced by Reflect (2026-11-16).
3. **Assignments is what the student still has to do, in two groups:** Outstanding and Upcoming, scrolled (Colin: "they're used to scroll").
4. **A card shows what a student wants;** the wordy parts come off ("far too wordy and confusing").
5. **Work sent goes to My Learning.**
6. **All Assignments is gone.** Replaces its parts of "Student page build rulings (2026-11-10, night)" 21.
7. **My Learning is the student's report card:** the year's grade through `calc.js`, then Your Work. Narrows "My Learning on the student page" 1; its rules 3, 4, 6 and 7 stand.
8. **Your Feedback, cleanly:** the result, overall comment, and each criterion's level and comment.
9. **Done is Log Out, and asks first** (Colin). Idle and midnight sign-outs stay silent.
10. **Unchanged:** returned work only; Missing wins at once.
11. **Demo Mode shows My Learning.**
12. **The switch is Show Overall Grade** (Colin: "a highly requested feature"). Off hides only the grade.
13. **No Work On Next on the student page** (Colin: "It seems like clutter"). Narrows 7.
14. **One status band across the top of each card, each status with its own word, icon and colour** (Colin). Only Missing is solid red; nothing turns red from the date alone. Replaces 4's red date.

## Settings on the student page: the gear (2026-11-17)

1. **The header holds the class's name and block as plain text, and one gear.**
2. **Settings, top to bottom:** signed-in name, Switch Class (two or more classes), Add Another Card, Text Size, Log Out last.
3. **Log Out still asks first;** Cancel sits where a double tap lands.
4. **Text Size zooms the whole card page:** Large 1.15, Larger 1.3; Normal draws as before.
5. **What the device keeps:** the size in the session entry, cleared with the session; nothing sent.
6. **Left out:** dark theme, the privacy link, and anything needing the server.

## Draft assessments (2026-11-16)

1. **The state is Draft and the action is Assign,** as in Teams.
2. **Save as Draft is a footer button.**
3. **No new scheduled date.** Date Assigned already does that.
4. **A Draft is on the Assignments page only.** No student, grade or report sees it; `calc.js` is unchanged.
5. **Unassign is in the card's ⋯ menu** until a student has work or a grade.
6. **The List view** shows Drafts with a filter and Assign.

## Assessment types (2026-11-17)

1. **The form's Type is the kind of task:** Written to Conversation; Audio, Video and Photo leave.
2. **Teachers add their own, in the form, per class,** saved on the assessment only.
3. **Old values are read, not rewritten.** Audio reads as Oral.
4. **Only the teacher sees a type.** No grade reads it.

## Reflect: one sign-in, a teacher's switch, and reflections a teacher builds (2026-11-16)

Colin: "No more QR code slips specifically for the questionnaires."

1. **One name: Reflect.** Replaces "The student page from the student's side" 2. The Term Questionnaire keeps its name.
2. **A reflection reaches a student through their card, with no slip.** Replaces Student voice 2 and narrows Student cards 4. Nothing deleted.
3. **The switch is the gate.** A closing date is optional.
4. **A teacher builds their own**, like Microsoft Forms (Colin). No file upload, NPS or branching.
5. **Required is checked on the student page, not by the database.**
6. **A reflection with answers cannot be deleted; turn it off.**
7. **See Answers:** counts, never an average; no group comparisons.
8. **A count on the student's Reflect tab.**
9. **The Core Competency reflections keep their own 1 to 4 scale.**

## The student Overview pictures the grade (2026-11-17)

1. **Start With These and Next to Work On come off.**
2. **The grade card holds Over the Year:** the grade day by day, through `calc.js`, in the grading style.
3. **Your Competencies, under the grade.** Since 2026-11-27, see "Your Competencies at a glance".
4. **What is behind every part, a point away.**
5. **One student only.** No class average or designations.
6. **All Your Work: every piece open to read,** no clicks.
7. **The Grades tab's rows still open in place.**

## Teacher's Delete Work is Unsubmit (2026-11-17)

1. **Delete Work is renamed Unsubmit,** on desktop and phone. Grades and comments stay.
2. **It is offered on any sent work of the student's own;** not a group's.
3. **The confirm says what goes.** Deleted photos can't come back.
4. **No new server rule.**

## Observation follow-ups (2026-11-17)

One column on `observation`, not a new system.

1. **A follow-up is a dated entry under one observation.**
2. **Resolved closes a Concern.** The count moved off the Dashboard on 2026-11-24.
3. **Never a card of its own.**
4. **Teacher-only.** Never prints, grades, or reaches students or Generate.
5. **Deleting an observation deletes its follow-ups**, after asking.

## Add Work for the Class (2026-11-17)

1. **Add Work for the Class is a page of its own** (Option B). Dropping onto the Work Wall risks a wrong drop showing one student's work to another.
2. **Nothing is saved until the teacher presses Add Work.**
3. **The build order:** one file per student, Split the Scan, folder, stickers.
4. **Stickers are optional, always** (Colin). Pieces are cut by page count, never by where stickers are.
5. **The rules the build follows:** file names never kept, no handwriting reading or outside service, only each student's pages uploaded, never sets Missing, Late or a zero.
6. **No database change until sticker sheets.**
7. **A class scan may have 150 pages, on this page only** (Colin). Every other upload keeps 20.
8. **The rest was built on Nov 17:** sticker codes name the student only.
9. **Split the Scan never names a pile by itself from last time.**
10. **Upside-down pages are not found from the picture.** Turn Every Page does it.
11. **A scan is not shared into the app from an Android phone's mail:** it could send work outside Canada.
12. **The answer key was not built with the rest.**
13. **Sticker sheets go ahead in real classes now** (Colin's choice); the district privacy officer has not been asked.
14. **The answer key is kept in the database, in a table of its own** — cancelled the same day.
15. **A scan is not shared into the app from Android mail** (ruling 11).
16. **Add Work for the Class is offered in every class.**
17. **One release when the last pull requests are in and main's browser tests are green.**

## The handout's pages to swipe through on what's left to do (2026-11-17)

1. **Which cards.** Due or Missing cards with a handout show its pages.
2. **What it looks like.** Full width, the page's shape, at most 70% of the screen, swiped sideways.
3. **More than one handout** follow one another.
4. **A tap opens the page full size.**
5. **Lazy, and inside the route's limits.**
6. **Demo Mode** shows it.

## The Dashboard's middle row (2026-11-17)

Teachers found the Dashboard "overwhelming"; the calm comes from the row between the top bar and the cards.

1. **The top bar and the student cards keep their look.**
2. **Two small changes to the top bar**.
3. **The middle row is an Inbox at two thirds and one Competencies tile at one third.**
4. **This will replace "Dashboard cards" 7's two cards side by side at one height.** Done in 7.
5. **Bulletins sits under the Inbox, and the row takes the whole first view.**
6. **The rest was delegated**: with Send Work off the slot shows Recent Assessments.
7. **The row is on** (Nov 18)
   - **Level Mix for every class**; a view the teacher picked wins.
8. **Choices made in the build**: Roll Call has no Mark Missing, since Missing can change a grade.

## Bulletins (2026-11-17)

A one-way class feed. It narrows Product shape: the class's own content, not a discussion.

1. **One way.** Students post nothing but Whiteboard sentences the teacher approves.
2. **Its own page, and the first tab on the student page.**
3. **A full tile on the teacher Dashboard.**
4. **Seen and reactions are for the teacher only.** Reactions are off by default.
5. **Link cards only, no embedded players.** No outside site sees a student who has not opened the link.
6. **A Quick Poll is a bulletin.** Names for the teacher, totals only on the TV.
7. **A Whiteboard's sentences are anonymous on the TV by default.** Nothing reaches the TV unapproved.
8. **Learner Profile shows counts and the student's own sentences.**
9. **The name is Bulletins** everywhere
10. **The teacher's phone app has it too.**
11. **The rest was delegated**.
12. **Three picks the plan made from the code**, each showing the least about a student.
13. **Still Colin's**
14. **`student_submit._bulletin_session_enrollments` mirrors `_session_classes`**
15. **Bulletins is on** (Nov 18).
16. **The privacy page, Download All My Data and the class backup** cover it; a backup holds no bulletins.
17. Colin told teachers before it was turned on, as `privacy.html` promises.

## Quizzes (2026-11-17)

A quiz is a way to do an assessment the teacher made, not a quiz service. It narrows Product shape again.

1. **A quiz is a Student Work answer on the assessment form**, "They Answer a Quiz".
2. **It feeds whatever scoring the teacher picks.**
3. **The first question types**: Choice, True or False, Number with a tolerance, Text assessed by hand.
4. **A competency needs at least three questions** before a level is suggested.
5. **A quiz can suggest Extending**, by the class's Points to Proficiency table.
6. **A suggested level counts nowhere until the teacher confirms it**, in every class.
7. **What students see when it comes back: "Teacher chooses".**
8. **A question may count toward no competency.**
9. **Tries: "Teacher sets tries".**
10. **Unfinished answers save to the class on the server as the student goes.**
11. **Chosen under his delegation**: under Best, the whole higher try counts, never a mix.
12. **The answer key never reaches a student's device before the work is returned to that student.**
13. **Still Colin's**
14. **Confirm again.** It never replaces a score the teacher set by hand.
15. **A student's marking is stored only beside a score it agrees with.**
16. **A one-try quiz where Reopen gave a second try counts the latest try.**
17. **A 0-point question carries no evidence.**
18. **On Points scoring the total is suggested whatever the number of questions.**
19. **See Your Quiz is on a returned piece's card and on Your Feedback.**
20. **The grade in the returned view is the page's own Your Result and comment**
21. **Right and wrong carry a word and a mark as well as a colour.**
22. **Nothing from `quiz-result` is kept on the device on a real sign-in.**
23. **Preview as Student works out the same reply from the teacher's own quiz, tries and confirmed marking.**
24. **Quizzes is on** (Q6).
25. **Download All My Data has two quiz sheets, and the right answers are in them**
26. **Every class backup says "Quizzes are not in this file."**
27. **The sample class's two quizzes are on the student page and in Preview as Student.**
28. **Colin waived the independent check before merge and the email to teachers before the release** ("release q6").
29. **Found while turning it on, for Colin**: where "Your Plan From Last Time" goes.

## See Your Work from My Learning (2026-11-18)

1. **Every piece with pages in has See Your Work**, marks or not.
2. **What a row on My Learning opens.**
3. **Marks follow the rules they had**
4. **When the pages show is the server's rule, unchanged.**
5. **Privacy.** Short-lived links, held in memory, gone at Log Out.
6. **Found while building, fixed with it**

## Rubric Levels, the BC six-point guides, How Folders Count (2026-11-19)

- **A rubric may have 2 to 6 level columns of its own**, each counting as a FullVision level, so no grade math changes.
- **The six-point mapping:** 6 Extending, 5 Proficient +, 4 Proficient, 3 Developing, 2 Emerging +, 1 Emerging. 0 is not a score; NR is Missing. Split, for Colin: 5 at 3+ or 4-, and 3 at 2 or 2+.
- **The three English 12 guides** are ready-made six-column rubrics
- **The editor is one design:** the Blank Rubric card, level headers typed in place.
- **How Folders Count** sits in Competencies, per folder.

## The reflections' questions edited on the page (2026-11-24)

1. **Edited where it prints**, in One Report's One Student view, for the whole class.
2. **Headings, not categories.**
3. **Moving and adding.**
4. **⌘Z (Ctrl+Z)** steps back through the named changes.
5. **Use This Wording in My Other Classes**
6. **Edit Questions in the panel** goes to the part on the page.
7. **Found while building, fixed with it**
8. **Follow-up, not built**
9. **Fixed Nov 25, from teachers' reports**:
   - **A reflection flows like any other part.**
   - **A page is as tall on screen as it prints.**
   - **⠿ and ⋯ stay until the pointer reaches them.**
   - **The writing lines print.**
   - **Legal paper, said where Print is pressed** (Colin chose this over Letter only).

## Reflect's builder works the way One Report's editor does (2026-11-24)

Reflect keeps its draft and Save, so students never see half-edited questions.

1. **Headings are called Headings.**
2. **Cards move as One Report's rows do.**
3. **Adding where the teacher is looking.** The footbar stays.
4. **Removing, and Undo.**
5. **Enter goes down the card, then makes the next one** ("the full chain").
6. **The card reads as lines, not boxes.**

## The phone's new look (2026-11-24)

Colin: "the phone is a tool to be used".

1. **The levels read EMG, DEV, PRF and EXT on the phone grader** ("teachers know those terms").
2. **Missing, Excused and Late are under ⋯ on work that is handed in.**
3. **For Revision sits beside Return and Next,** and a return is held seven seconds so Undo never takes a grade back from a student.
4. **The Students card is the student's My Learning.**
5. **A list a teacher finds a student in by position never reorders itself.**
6. **Bulletins on the phone:** Remind moves a bulletin to the top and sends nothing.
7. **The profile leads with what the student said.**
8. **No grey lines of explanation on these screens.**

## Observations off the Dashboard (2026-11-24)

Colin: "toss the grid, keep the signal."

1. **The grid is gone from the Dashboard.** Supersedes "Observations (2026-10-18)" item 4.
2. **The Observations page's roster shows the days since each student was last observed**.
3. **Not Observed in 3+ Weeks**
4. **Open concerns moved to the Observations page.** Replaces "Observation follow-ups (2026-11-17)" item 2's dashboard flag.

## The Assignments toolbar: Search, Show, New (2026-11-25)

Colin chose "Three Things": Search, Show, New.

1. **Search carries Filter in its right end.**
2. **A chip for each filter that is on.**
3. **Show is a standard `.seg`**: All, Submitted, To Grade, To Return, Not In.
4. **To Return is a Show option; the amber "N to return" pill is gone.**
5. **⋯ holds what was spread across the bar.**
6. **+ New Assessment has a ▾ joined to it.**
7. **The menus are the page's own.**
8. **A card's category pill is a button**
9. **Point to preview:** resting on a Show option dims what it would hide.

## The Gradebook toolbar and filter, in the Assignments bar's style (2026-11-25)

1. **Search carries Filter in its right end.**
2. **Show replaces the amber pill**: All, To Grade, To Return, Questions.
3. **To Grade, To Return and Questions can no longer be combined.**
4. **A chip for each filter that is on**
5. **The filter panel floats over the grid, under Search.**
6. **Print Grades and Export now sit under ⋯.** Replaces "Print Grades on the Gradebook toolbar".
7. **Point to preview.**

## The Dashboard's toolbar and Students bar, in the Assignments bar's style (2026-11-25)

1. **Class Settings is the tinted secondary button.**
2. **The Students bar reads** Students N, Cards | Grid, Search, Show, sort.
3. **Flagged is now a Show choice.**
4. **The sort stays the native select.**
5. **Point to preview.**

## The Reporting toolbar, in the Assignments bar's style (2026-11-25)

1. **Report, Copy and the student picker are grey.**
2. **Edit Student and Where This Information Comes From sit under ⋯.**
3. **The Ready count has a track.**
4. **Approve and Next and Print Reports are one size and one width.**
5. **Print Reports › when everyone is Ready.**

## The Bulletins write bar, in the Assignments bar's style (2026-11-25)

1. **The closed bar** has Add a File and Add a Link buttons.
2. **The open box** keeps Announcement and Reminder.
3. **Let Students React is a row of its own.**
4. **The "N students can see it" count beside the title is gone.**
5. On an iPad the controls are 44 tall.

## The Observations feed's bar and filter, in the Assignments bar's style (2026-11-25)

1. **Search carries Filter in its right end.**
2. **Show replaces the amber "N Open Concerns" pill.**
3. **The seven outlined filter chips and their popovers are one panel of three columns**
   - **Student is the roster's job.**
   - **Assessment and Quoted were dropped**; the data is untouched.
4. **A chip for each filter that is on.**
5. **The "N observations" count at the right is gone.**
6. **Clear Filters lets go of the panel's filters and the students picked in the roster.**
7. **This bar's controls are the standard toolbar height.**
8. **A card's type badge and its tags filter.**
9. **Point to preview.**
10. **The capture strip, the roster and the cards' look are unchanged.**

## Class Settings bars, in the Assignments bar's style (2026-11-25)

1. **New Class** and **Open Gradebook** are the tinted secondary button.
2. **Class Actions is a grey ⋯ button.**
3. **The tabs lose their counts.**
4. **The Students bar**
5. **Two sentences and a count are gone.**
6. **`.cm-action-btn` elsewhere is untouched**
7. On an iPad the controls are 44 tall.

## A comment bank per rubric (2026-11-25)

1. **Same As stays exactly as it is.**
2. **Only Add to Bank keeps a comment.**
3. **A banked comment belongs to one criterion of one rubric, at the level it was given.** Comments on one competency are about different tasks.
4. **Last Time stays, above the comment box as a line of text**
5. **The rubric writer stays the grid.**
6. **No sliders, no codes, no "where is it kept" choice.**
7. **Left out of this build:** the Curriculum line, the phone grader, any rename.

The bank is teacher-only and never reaches a student.

## The Gradebook's card and menu on a student's name (2026-11-25)

1. **The card has no competencies.**
2. **The categories are the student page's Course Grade strip.**
3. **Missing Work lists up to five pieces**, by the student page's own model.
4. **A click on a name opens a menu, not the student's page.**
5. **The menu**: **Mark Missing**, **Excuse** and **Clear** among its lines.
6. **The lists.** A cell is blank when it has no grade (Colin: "blank means no grade"). Scored work is never changed.
7. **One use is undone**
8. **Not built**

## The comment says the year, not the term (2026-11-25)

Colin: "teachers always grade year-to-date and never in individual, isolated terms."

1. **The comment's attendance sentence prints the year's total.** Replaces "Attendance when an earlier report is blank".
2. **Attendance frames h79-h90 replace the twelve that said "this term".**
3. **Missing-work frames m22-m28 replace m02-m21.**
4. **Retired sentences stay readable by id.** No id is reused.
5. **The other bank sentences say the year too.**

## The owner's health page (2026-11-26)

1. **fullvision.ca/health**
2. **Usage counts**: counts only, owner only.
3. **Errors** stay in Sentry; no new secret.

## Your Competencies at a glance (2026-11-27)

The Overview is "an at-a-glance overview while the student is standing next to you".

1. **The card names the strongest competencies and the next to work on**
2. **The picks are the Competencies tab's own rule**
3. **A competency scored once is not ranked.**
4. **How the levels split stays above the names** ("Keep the split bar").
5. **See All opens the Competencies tab.**
6. **What a tile did, a bar does.**
7. **The label is "Next to Work On"**

## The Parent / Guardian Response's place and options (2026-11-27)

1. **Place: Bottom or After Part Above.**
2. **Student's Name**, off at first.
3. **Cut Line**, off at first.
4. **Return By** is a date.
5. **Comment Lines** stays.
6. Saved copies reprint unchanged.

## The Student Page on a printed report (2026-11-27)

1. **The code opens the page's address, never a card.**
2. **Two ways, both off at first:** in the Letterhead, or a Student Page part.
3. **Only where the class's Student Page is on.**
4. **One inch square.**
5. **The BC Proficiency Scale, restyled**. No step meters: they read as a score out of four.
6. **Printed pages are never in colour** ("it can never be colour- ever.").
7. Saved copies reprint unchanged.

## Self-hosted fonts (2026-11-28)

1. **Inter on every screen**
2. **From fullvision.ca, never a font service.**
3. **Two files.**
4. **Print is unchanged**
5. **Fit tests keep the wide stand-in.**

## Students' typed work (2026-11-27)

1. **Kept as text in the database.**
2. **Formatting:** bold, italic, underline, lists, two headings, tables; links not clickable.
3. **Length:** about 60,000 characters.
4. **Drafts saved on the server**
5. **Teachers pin comments to passages**
6. **Any assignment that takes work** also accepts writing.

Supersedes "Grades, photos and sign-in on the student page" 8 for typed work.

### How pinned comments work (2026-11-30)

1. **Select words, or Comment with nothing selected.**
2. **The card has a ✕, no Cancel button.**
3. **From the Bank fills the field.**
4. **The comment column shows only while there are comments.**
5. **Writing stays at reading size.**
6. **Students see comments tinted and numbered.**
7. **The phone reads writing and comments, and adds them.**

## Pronouns suggested by MyEd's Gender (2026-11-29)

1. **M is he/him, F she/her, X they/them.**
2. **A suggestion, never a final answer.**
3. **Never over pronouns already on file.**
4. **Gender is not kept.**

## Course Percentage locks with Points and Proficiency (2026-11-29)

1. **Locked until Edit.**
2. **One Edit opens both cards.**
3. **Nothing is written before Save.**
4. **Save writes both**
5. **Save Categories is gone.**

## Undo keeps its second send (2026-11-30)

1. **Not built** (Colin, Nov 30: close B4): removing Undo's second send, which alone restores a mark from a tab that is behind.
2. **The send stays public.**

## Write a Bulletin is a blank note, not a dashed box (2026-11-30)

Dashed means a drop target. A solid pale-blue blank note; not grey, which reads as off.

## A long bulletin shows whole when the tile has room (2026-11-30)

1. **A note grows to show its whole message.**
2. **Short notes do not grow.**
3. **The row's split is unchanged.**

## A Word file becomes writing (2026-11-30)

1. **A .docx is writing.**
2. **On the student's device only.**
3. **The student checks it first.**
4. **Files that can't** say what to do instead.
5. **Teacher Add Work is not in it yet**

## The App Icon Count (2026-11-30)

1. **Live, by push.**
2. **Count only.**
3. **Quiet.**
4. **Turned on by the person.**
5. **Push is for teachers only.**
