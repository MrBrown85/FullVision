# FullVision

A gradebook and report writer for BC classroom teachers, on the proficiency scale (Emerging, Developing, Proficient, Extending, with + and −) and letter/percent for grades 10–12. Only teachers log in; students open their own page with a printed card.

Live at fullvision.ca. Owner: Colin Brown, a Surrey (SD36) teacher. Before changing grading or what students see, read `docs/ROADMAP.md`, `docs/DECISIONS.md` (to 2026-11-30) and `docs/decisions/` (one file per decision since; its README says how to add one).

## Stack

- **Database:** Supabase `gradebook-prod` (`novsfeqjhbleyyaztmlh`, `ca-central-1`). Every write is a `public` RPC. RLS is on every table through the `fv_owns_*` functions. The anon role can run no functions. Student data stays in Canada.
- **Front end:** strict TypeScript (types Node can strip: no enums or namespaces), no framework, ES modules, built by Vite (`scripts/build.sh`). Netlify serves the `production` branch; `netlify/edge-functions/inject-env.js` injects the Supabase URL and key and a CSP nonce.
- **Errors:** Sentry (`shared/sentry-init.js`).
- **Next:** new screens in React (web) and SwiftUI (Mac and iPad), on the same database, data layer and grade math (`docs/decisions/2026-12-21-rebuild-in-react-and-swift.md`). The code in `teacher/` stays as it is built now until the switch. New code's rules: `docs/new-code.md` (`npm run check:new`).

## Where things live

- `shared/calc.ts`: all grade math. Nothing else computes a grade.
- `shared/data.ts`: the data layer (cache, RPCs, offline outbox, class loading).
- `shared/seed-data.js`: Demo Mode's class, the only sample data.
- `shared/reporting-term-presets.ts`: schools' reporting periods; refresh each August.
- `teacher/`: the desktop app. `teacher-mobile/`: the phone app. `s/`: the student page. `ios/`: the students' iPhone app (Swift; `ios/README.md`).
- `supabase/functions/`: the edge functions, deployed apart from Netlify.
- `migrations/`: applied SQL, one file per change, each saying what broke and why. `schema.sql`: a readable snapshot, not a replayable log.
- `data/bc-curriculum-*.json`: the curriculum bank's source. `scripts/build-curriculum-bank.mjs` builds `curriculum_by_course.json` and `curriculum_data.js`; never edit those by hand.
- `tests/`: Vitest. `e2e/`: Playwright (`npm run test:e2e`). `e2e-real/`: against a live account.
- `GLOSSARY.md`: what each word means.
- `docs/`: also `ARCHITECTURE.md`, `screens.md` and `plans/`.

## Running things

```bash
npm test                 # vitest
npm run dev              # Vite dev server on :8347, no keys
npm run dev:local        # with Supabase env, as Netlify injects it
npm run format:check     # prettier; CI enforces it
```

Demo Mode (`/login.html?demo=1`) runs with no Supabase. Every feature must work there.

## Rules

1. **Never test a migration against `gradebook-prod`.** Use a Supabase branch or `begin … rollback`. Before any change to prod, tell Colin in plain words what it does, what happens to existing data, and whether it can be undone. Attach the SQL, and apply only on his OK (`docs/migrations.md`).
2. **Grade math changes and anything that deletes data need Colin's review.** Say so in the PR. New words and colours on screen are Colin's choice.
3. **Grades always follow the class's grading style** (Proficiency / Letter / Both) through `shared/calc.ts` (`formatLevel`, `studentGradeSummary`). Never `toFixed` a level or format a grade outside it.
4. **Demo Mode is the only sample data.** No Welcome Class, no seeded rows for signed-in teachers.
5. **Sync failures show only on the sync dot.** No banners, toasts or failed-item lists.
6. **Client ids:** `createCourse` and friends return a local id (`c` + base36 timestamp) and re-key to the server UUID when the RPC resolves. A local id reaching the database is a bug.
7. **Every write RPC is idempotent** through `p_idempotency_key` (`fv_idem_check`); keep that when adding one. The old one-cell score writes (`upsert_score`, `upsert_tag_score`, `upsert_rubric_score`, `save_score_comment`, `set_score_status`, `clear_score`, `set_rubric_check`) overwrite by student and assessment and take no key.
8. **One pull request per landing train; a release is a separate step.** A PR merges only when the required checks `test-and-format`, `browser-tests` and `iphone-app` pass. **Quick checks before a merge, thorough ones after** (Colin, 2026-12-22): a PR gets the unit tests, the browser tests in Chrome and the Swift apps' quick check; Safari runs on main after each merge and nightly, and the long simulator tests after each merge. **Run only the tests for what you changed, then push: the checks do the full sweep, so never run a whole suite on the Mac** (`docs/testing.md`). The Swift checks run on GitHub's Macs. Set auto-merge when it opens and confirm it (`gh pr view N --json autoMergeRequest`). If main's run is red, whoever caused it opens the fix next (check `gh pr list` first). Merging to `main` deploys nothing; a release is one PR into `production`, only when Colin says (each costs a Netlify credit). It ships main if main's latest browser run is green, else the newest green main commit (`git push origin <sha>:refs/heads/release/<sha>`, then `gh pr create --base production --head release/<sha>`). No merge freeze. End commit messages with the session's attribution line.
9. **Plain language in the UI:** Title Case for labels, headings, buttons and tabs; plain sentences for hints and messages. No jargon without a legend, no all-caps prompts. The rest: `docs/design.md`.
10. **Don't touch** `fullvision-user-inputs.xlsx`, `fullvision-documentation-inventory.xlsx`, or the gradebook site's CSS from classroom-content work.
11. **A new feature goes `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/implement`.** Small fixes skip this. Specs and tickets stay in `.claude/work/`, never on GitHub. Tests are only for a grade, a save, or who can see what, and are written first (`tdd`).

## Where things stand

`docs/STATUS.md` (one file per feature with work left) and `docs/ROADMAP.md` (open work).
