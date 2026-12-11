# Real-Supabase end-to-end tests

These tests exercise the production write path against the live `gradebook-prod` Supabase project. Unlike `e2e/` (which mocks auth and seeds via `localStorage`), these tests sign in as a real user, hit real RPCs, and assert state by querying tables directly.

They exist because the mocked tests cannot detect data-loss bugs that live in the auth + RPC layer.

## Layout

```
e2e-real/
├── helpers/         shared auth, course, db, ui, fixture, student and student-page helpers
├── persistence/     one spec per thing the app saves
└── student/         the student page in a browser, against the live server
```

## Test surfaces

- **Per-entity specs** (`persistence/`) — every entity that the UI writes has its own spec covering create, edit, delete, race-immediate-signOut, and value round-trip. Drives the production write helper, not the RPC directly. Coverage: students, categories, curriculum, assignments, grades, observations, rubrics, modules, notes, goals, reflections, term-ratings, tag-scores, custom-tags, course-config, section-overrides, score-feedback (score comments, report notes, status, Clear Score), rubric-scoring (levels, comments, ticks, Fill, Edit a Copy, Comment Bank), returns (Return, Return for Revision, Handed In on Paper, Delete Work, Student Work settings), writing (Add Writing, writing comments, Mark Up), attendance-dibels-self (term attendance, bulk attendance, DIBELS, Core Competency self-assessment, Send Answer), observation-follow-ups (editing an observation, follow-ups, sentence starters), quiz-collab (quizzes, pairs and groups), report-config (report settings), comment-templates (the personal comment bank), report-issues (issued report copies), questionnaires (reflections and term questionnaires), bulletins (post, delete), assessment-links (links on a piece), quiz-marking (points and notes on Text answers), quiz-types (a quiz with every question type, a passage and a picture, answered by a student), recording-settings-teams (recording settings, OK and Say No on student groups).
- **The student page** (`student/`) — the real `/s/` page in a browser of its own (a phone), served by `dev:local` with the live address, asking the real `student-submit` function and database: no fake server. A student signs in by typing a printed card's code and password, then hands in a photo and unsends it, hands in a revision after Return for Revision, writes and hands in typed work (the draft still there after a reload), answers and sends a quiz and sees it returned, answers a reflection, and reads a returned comment. The teacher sets each class up through the app's own writers and checks the result through the teacher's own reads (`list_course_submissions`, `list_course_feedback`, `list_quiz_tries`, `list_course_responses`). They exist because the `e2e/student-*.spec.js` specs answer the page from a fake function (`e2e/student-card-fake.js`): on Dec 10 2026 the live database refused the function's sign-in, students could not hand in work, and every one of those specs passed. Run them after any change to `s/`, the `student-submit` function, or a migration the student page reads: `PORT=8392 npx playwright test --config=playwright.real.config.js e2e-real/student/` (about 5 minutes). They also run nightly against live (`.github/workflows/live-student.yml`).

## Required setup

These tests are skipped automatically when env vars are missing. To run them locally you need:

1. **A disposable test account in `gradebook-prod`.** Sign up at https://fullvision.ca/login.html with an email like `fv-tests+1@example.com`. Before each test the suite deletes the account's test classes (names starting `FV-PERSIST-TEST`), so they don't pile up.

2. **A `.env` at repo root** with the following (gitignored — do not commit):

   ```
   SUPABASE_URL=https://novsfeqjhbleyyaztmlh.supabase.co
   SUPABASE_KEY=sb_publishable_FfgtpNV7PStzUvYVD7qWOg_aAVjGrTY
   TEST_USER_EMAIL=fv-tests+1@example.com
   TEST_USER_PASSWORD=<the-password-you-set>
   ```

   `SUPABASE_URL` and `SUPABASE_KEY` are also used by `npm run dev:local`. The publishable key shown is the production `prod202604` key; the legacy anon key works too.

3. **Playwright browsers installed.** If you've already run `npm test:e2e` once they are. Otherwise: `npx playwright install chromium`.

## Running

```bash
# Full suite — every persistence spec (about 1.5 hours serial)
npm run test:e2e:real

# Another server already on 8347: move this run's server
PORT=8392 npm run test:e2e:real

# One spec while iterating
PORT=8392 npx playwright test --config=playwright.real.config.js e2e-real/persistence/rubrics.spec.js

# Race tests only — when debugging queue / sign-out timing
npm run test:e2e:real:race

# Watch the browser during a run
npm run test:e2e:real:headed

# Target one test by name
npx playwright test --config=playwright.real.config.js -g "value round-trip"
```

### When Sign Out stops

The app's Sign Out stays signed in when a write is still queued or has failed, and asks the teacher first (`window.signOut` resolves `{ unsent }`, `shared/supabase.js`). The tests never force past that: `signOut` in `helpers/auth.js` fails with `Sign Out stopped: … Failed: <rpc>: <server's error>`. That line is the write that would have been lost. It is either a real save bug or a test sending something the server now refuses (a stale value or shape).

### When to run what

- **Full suite** — before merging a structural change (new RPC, new write path, new entity); locally only — the suite is too slow to gate every PR.
- **Race only** — when chasing a specific sign-out / queue regression; tag is on every spec's race-immediate-signOut test.

## What these tests don't do

- **They don't reset the test account between runs.** Test classes are deleted before each test; the auth.users row and teacher-level rows (comment bank lines, observation starters) persist. If the test user account drifts into a weird state, sign in via the UI and clean up manually.
- **They don't gate CI.** `student/` and `persistence/` run on GitHub nightly and by hand (`.github/workflows/live-student.yml`: the student page first, then teacher saves, each reported even if the other fails; about 25 minutes; with the `TEST_USER_*` and `SUPABASE_*` repository secrets; without them it skips and says so). A failure opens or updates one issue labelled `live-student-failing`; a pass closes it. Run `persistence/` locally before merging anything that touches the persistence layer. The nightly run uses the same test account, so don't start a local run at 10:00 UTC. A third run, `e2e-live/` (`playwright.live.config.js`), checks the deployed site after each release (`.github/workflows/live-site.yml`); it uses `helpers/auth.js` and `helpers/course.js` against `https://fullvision.ca` and shares the nightly's concurrency group. See "Live checks" in `docs/testing.md`.
- **They run serially (one worker).** The tests share a test user and would race on cleanup if parallelized.
