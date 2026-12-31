# The Student Page

What is left of the page students open with a card (`s/`): handing in, Word files, reflections and what the server works out. The page is built and released. Quizzes are in `docs/plans/quizzes-plan.md`, recordings and groups in `docs/plans/audio-submissions-plan.md`, bulletins in `docs/plans/bulletins-plan.md`, and the iPhone app in `student-iphone-app.md`.

Boards: "Photo Submissions" (https://claude.ai/artifact/GhXQnhDhoxsdfbvVq8QfjF) and the student voice canvas (https://claude.ai/artifact/B7CKPGG7LXFBHwQRxzbCjT). Colin's answers are in `docs/DECISIONS.md`, "Student page build answers (2026-11-09)" and the rulings after it.

## Results Worked Out on the Server

**It touches what students see of their grades, so each step needs Colin's review.** The server works out results when asked, and the iPhone app asks. The web page still works out its own with `shared/calc.ts`. After this, the page shows what it is sent, and grades not yet returned still never leave the database.

Asked with `shape: 2`, `student-submit` adds the results to its reply. A request without it gets today's answer, byte for byte. A failure leaves the page open with results marked as not loaded and Try Again, never a guess. The function that works out a page has no `await`, so one student's marks can't reach another's reply. No result, name or id goes in a log.

| Step                        | What changes                                                                              | Done when                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 3. Compare on the live site | The page asks for both, still shows its own, and reports whether they match               | Two school weeks with no unexplained difference, in Proficiency, Letter and Both classes |
| 4. Switch                   | The page shows the server's results, and its own when a reply has none                    | Colin says yes after seeing step 3's counts                                              |
| 5. Clean up                 | A real card stops downloading `calc.ts` and `constants.ts`, and raw marks stop being sent | A real card opens with neither file, and Demo Mode still loads both                      |

- **Step 3 reports** matched or not, the grading style, which field differed and the two fingerprints of the grade files. Never a grade, name or id. Only replies with equal fingerprints are compared. It goes through a small `compare` route with the other routes' limits. Check the privacy page's wording first.
- **The same math in both places** is the main risk: the site and `student-submit` are released apart. **To build with step 3:** a release whose fingerprint changed deploys `student-submit` from the same commit, straight before Netlify, and `live-site.yml` compares the site's fingerprint with the `version` route's.
- **Step 5 replaces four places** that wait for those files: `gradesAreIn` in `s/assignments.ts`, the wait before the page opens in `s/app.ts`, the level name in `s/quiz-level.ts` and the points in `s/quiz-model.ts`. In step 5 `quiz-result` also sends its level's name in words. Through step 4 either side can be released first, and going back is one release. From step 5 the function goes first, and going back means releasing the earlier page; the function keeps answering both ways.
- **The one grade math** (`docs/decisions/2026-12-30-one-place-for-grade-math.md`) moves a student's grades to `layer/grades/`. Check where that stands before starting.

**For Colin:** compare for two school weeks before switching? Recommended: yes, from when classes are back.

## Word Files

A student's .docx becomes writing in the browser, and the original is kept for the teacher (`docs/decisions/2026-12-01-keep-word-original.md`). A .doc or .pages is kept as a file.

**Not built:**

- A Word file in Add Work for the Class and the phone's Add Work. They still say "Save it as a PDF first".
- A revision sent as a kept file, the student's sent card naming a kept file, and the Work Wall's tile for one.

**Waits on Colin:**

1. Text boxes: their words are kept as paragraphs. Drop them instead?
2. Footnotes and endnotes come across as a numbered list at the end, with the [1] marks left in the text. Keep, or drop?
3. .doc and .pages show in the chooser so their steps can show.
4. Can students download their writing as a Word file? Not today.
5. Can the teacher read writing a student has started but not sent? Not today: the ruling is that the teacher sees nothing until Send (`docs/DECISIONS.md`, "Students' typed work (2026-11-27)" 4). It would need a migration and a line in the student's editor.

**Owed:** a Google Docs .docx export test (needs Colin's account), and a real iPhone and iPad.

## Highlighting a Student's Writing

Pages have Mark Up's highlighter, which snaps to the line. Writing has only comments. To build: select the words, then **Highlight** beside Comment, in Mark Up's colours, with no comment needed. A click on a highlight offers Remove. It is kept and returned with the writing's comments, and the student sees it then.

**For Colin:** build it? Recommended: yes. Files kept as they are (PowerPoint, Excel) stay downloads, marked in their own apps. Recommended: yes.

## Handing In

- **Server check for a file sent as it is** when Text Editor is off: `student_submit.file_start` (`database/functions/student-document.sql`) doesn't answer `kind_off` yet. The other kinds are refused in `student-send.sql`.
- **Waits on Colin:** whether Students Make Their Own Groups shows on a piece that takes no work. Today it shows only when Student Work is Yes.

## Passkeys

"Cards enrol, passkeys return." After the first card scan, a student comes back with Face ID, a fingerprint or the phone's PIN. No Microsoft or Google sign-in. A passkey attaches to the device's session.

**Paused** (`docs/DECISIONS.md`, "Wave 0 rulings (2026-11-13)" 6). To restart, Colin approves the drafted screens and words (five choices), and the migration, with the privacy page change. Then: a keys table and two routes; the offer after the first card check, and coming back with it; a shared Chromebook signed in from the student's own phone; the teacher removing a device's key. A student with no passkey loses nothing, and no face or fingerprint data reaches the server.

## Missing-Work Reminders

Opened from the Gradebook: students with missing work, all ticked, with their missing assignments and who the email goes to. Each student's preview has an editable intro and closing. Open [Name]'s Draft opens a draft in the teacher's own mail app and steps to the next student. Copy Email is the fallback. No repeat sending, and no new server code.

**Ask Colin first:** he chose copying an address over `mailto:` (November 5), and the new app keeps no parent or student emails (`docs/decisions/2026-12-23-no-family-or-student-emails-in-the-new-app.md`), so this design may no longer stand.

## The Course Question Bank

Student-facing questions for every competency in `curriculum_by_course.json`, so a teacher of any course finds the self-assessment already written. For each: a rating of its I Can statements (built), "Tell about one time this term you …", and a next step with a sentence starter.

- One read-only bank file, by course, then competency, with a `curriculum_year`, loaded only when needed and never stored with a class.
- About 6,000 questions, made a subject at a time from the Ministry text and I Can statements. House rules: no jargon, a Grade 8 reading level for grades 8 and 9 and Grade 10 for 10 to 12, no yes-or-no questions.
- A class made from a BC course gets its self-assessment from the bank, and a custom class gets the rating question only. A curriculum update remakes only the competencies that changed. A teacher's edit stays with the class.
- Start with Colin's courses: Humanities 8, Socials 10, History 12, Philosophy 12.

Later: sending reminders and reports from FullVision (needs the district), interview mode on Observations, and paper entry.

## In Their Words on a Report

Not built, by ruling (`docs/DECISIONS.md`, "Wave 0 rulings (2026-11-13)" 6). A reflection is never quoted in anything a family reads, and an observation made from one stays out of reports.

## MyEd Input and the Export Sheet

**Paused by Colin** (`docs/DECISIONS.md`, "Student page build rulings (2026-11-10, late night)" 15). The facts and the build list are in `docs/plans/myed-integration.md`. An early sketch is in closed pull request 1031.

## Smaller Things Not Built

- A quiz posted while a student has the class open shows its buttons only after they open the class again (`docs/decisions/2026-12-04-student-page-reads-again.md`).
- "What's new" doesn't list feedback with no grade, and nothing checks for such pieces before printing reports.
- Your Feedback: Go Through the Notes, one at a time. The help article's pictures of it were not retaken after its last change.
- Group rows: Preview as Student and The Whole Rubric show no "You" or "Your Group".
- The Chromebook's pinned Hand In bar.
- A student's first list waits for more script after the card is entered. It could be fetched while they type.

**Listed as not built on November 11 and not checked since.** Look at the code before building any:

- **Cards and preview:** Preview from the grader; Read Aloud.
- **Photos:** a live camera viewfinder.
- **Mark Up:** place labels beside each note; a note's words in a bubble. On the phone, marks save on Done or a page change, so closing the app loses them.
- **Reflect:** Make My Plan after the teacher answers; the board's Course Goal card; "answered your question" in What Changed; reflection rows on the one-student view; voice input.
- **Groups:** name chips on the student's card; a student's own Replace and Unsend after adding pages; Delete Work for a group.
- **My Learning:** All 8 Skills; Send It on Missing work; Compare 2; Evidence Picks (not until drawn).

**For Colin:**

- May a teacher see that a student opened returned work? Two rulings disagree, so it is hidden until he rules (`docs/DECISIONS.md`, "Per-student options on the Student Page (2026-11-17)" 4).
- Turning Send Work off after photos were sent gives no reminder.

## Risks That Hold for Any Change Here

- **A draft leaks to a student or family.** Students read grades through one place on the server, and reports choose their scores in one place. Tests check both.
- **The grade math changes by accident.** The golden file passes unchanged in every pull request that doesn't say "math" in its title.
- **Student data leaves Canada.** Storage and the edge function stay in `ca-central-1`, and `s/` loads no Sentry.
- **Demo Mode calls the server.** `tests/demo-mode-no-server-calls.test.js` covers each new module.
