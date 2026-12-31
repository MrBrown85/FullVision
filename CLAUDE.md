# FullVision

A gradebook and report writer for BC classroom teachers, on the proficiency scale (Emerging, Developing, Proficient, Extending, with + and −) and letter/percent for grades 10–12. Only teachers log in; students open their own page with a printed card.

Live at fullvision.ca. Owner: Colin Brown, a Surrey (SD36) teacher. Before changing grading or what students see, read `docs/ROADMAP.md` and the topic's page in `docs/decisions/topics/` (what holds now; `docs/decisions/README.md` lists them and says how to change one). `docs/DECISIONS.md` says where an older decision named in code went.

## Stack

- **Database:** Supabase `gradebook-prod` (`novsfeqjhbleyyaztmlh`, `ca-central-1`). The live tables are in the schema `fv`, which no signed-in user can touch: every save to a class goes through `public.exchange`. The old tables, in `public`, are kept until after July 2027. `fv-move-keep`, the job that kept the two sides the same, is off since Dec 29 2026, so they get nothing new (`docs/ARCHITECTURE.md`). The anon role can run no functions. Student data stays in Canada.
- **Front end:** strict TypeScript (types Node can strip: no enums or namespaces), ES modules, built by Vite (`scripts/build.sh`). React on the computer; no framework on the phone and student pages. Netlify serves the `production` branch; `netlify/edge-functions/inject-env.js` sets a CSP nonce.
- **Errors:** Sentry (`shared/sentry-init.js`).
- **Live since Dec 29 2026:** the React app, a new data layer and new tables (`docs/decisions/topics/data-and-saving.md`). The Mac and iPad apps are set aside; the Mac app stays closed, as it saves to the old tables. Code rules: `docs/new-code.md` (`npm run check:new`).

## Where things live

- `app/`, `features/`, `ui/`: the computer app.
- `door/`: the only way a screen reads or saves (`docs/data-api.md`). Screens import `data-api/`; `FV_LAYER=new`, which the live build has, puts `door/` in its place.
- `layer/`: the data layer (`layer/README.md`). `shared/data*.ts` is the old one.
- `layer/grades/`: the one place that works out a grade (`tests/one-grade-place.test.js` holds everything else to asking it). `shared/calc.ts`: a student's grades, until they move there; change a rule in both till then (`docs/decisions/topics/grades.md`).
- `door/sampleClass.json`: Demo Mode's class, the only sample data (`shared/seed-data.js` on the old data layer).
- `shared/reporting-term-presets.ts`: schools' reporting periods; refresh each August.
- `teacher-mobile/`: the phone page. `s/`: the student page. `ios/`: the iPhone apps and the Mac app (Swift; `ios/README.md`).
- `supabase/functions/`: the edge functions, deployed apart from Netlify.
- `database/`: the live tables and functions, one file each (`database/README.md`).
- `migrations/`: SQL applied to the old tables, one file per change, each saying what broke and why. `schema.sql`: a readable snapshot, not a replayable log.
- `data/bc-curriculum-*.json`: the curriculum bank's source. `scripts/build-curriculum-bank.mjs` builds `curriculum_by_course.json` and `curriculum_data.js`; never edit those by hand.
- `tests/`: Vitest. `e2e/`: Playwright (`npm run test:e2e`). `e2e-saves/`: saves to a throwaway database (`npm run test:saves:new`). `e2e-live/`: against the live site, after a release.
- `GLOSSARY.md`: what each word means.
- `docs/`: also `ARCHITECTURE.md`, `screens.md` and `plans/`.

## Running things

```bash
npm test                                             # vitest
FV_LAYER=new npx vite --config vite.app.config.mjs   # the computer app on :8350, no keys
FV_LAYER=new npm run dev                             # the phone and student pages on :8347, no keys
npm run format:check                                 # prettier; CI enforces it
```

Demo Mode (`/login.html?demo=1`) runs with no Supabase. Every feature must work there.

## Rules

1. **Never test a migration against `gradebook-prod`.** Use a Supabase branch or `begin … rollback`. Before any change to prod, tell Colin in plain words what it does, what happens to existing data, and whether it can be undone. Attach the SQL, and apply only on his OK (`docs/migrations.md`).
2. **Grade math changes and anything that deletes data need Colin's review.** Say so in the PR. New words and colours on screen are Colin's choice.
3. **Grades always follow the class's grading style** (Proficiency / Letter / Both), and only `layer/grades/` works one out or words one (`grades.ts`, `overall.ts`, `words.ts`). Never `toFixed` a level, divide points by a total, or word a grade anywhere else. The student page still asks `shared/calc.ts` until it moves.
4. **Demo Mode is the only sample data.** No Welcome Class, no seeded rows for signed-in teachers.
5. **Sync failures show only on the sync dot.** No banners, toasts or failed-item lists.
6. **Client ids:** every id is a UUID made on the device, and the server keeps it (`layer/ids.ts`, `layer/slot.ts`). An id that is not a UUID reaching the database is a bug. Only the old data layer makes local ids and re-keys them.
7. **Every write is idempotent:** a change has an id made on the device, and `exchange` answers a second send with the first one's outcome; keep that when adding a write. The old tables' write RPCs do it through `p_idempotency_key` (`fv_idem_check`).
8. **One pull request per landing train; a release is a separate step.** A PR merges only when the required checks `test-and-format`, `browser-tests` and `iphone-app` pass. **Quick checks before a merge, thorough ones after** (Colin, 2026-12-22): a PR gets the unit tests, the browser tests in Chrome and the Swift apps' quick check; Safari runs on main after each merge and nightly, and the long simulator tests after each merge. **Run only the tests for what you changed, then push: the checks do the full sweep, so never run a whole suite on the Mac** (`docs/testing.md`). The Swift checks run on GitHub's Macs. Set auto-merge when it opens and confirm it (`gh pr view N --json autoMergeRequest`). If main's run is red, whoever caused it opens the fix next (check `gh pr list` first). Merging to `main` deploys nothing; a release is one PR into `production`, only when Colin says (each costs a Netlify credit). It ships main if main's latest browser run is green, else the newest green main commit (`git push origin <sha>:refs/heads/release/<sha>`, then `gh pr create --base production --head release/<sha>`). No merge freeze. End commit messages with the session's attribution line.
9. **Plain language in the UI:** Title Case for labels, headings, buttons and tabs; plain sentences for hints and messages. No jargon without a legend, no all-caps prompts. The rest: `docs/design.md`.
10. **Don't touch** `fullvision-user-inputs.xlsx`, `fullvision-documentation-inventory.xlsx`, or the gradebook site's CSS from classroom-content work.
11. **A new feature goes `/grill-with-docs`, `/to-spec`, `/to-tickets`, `/implement`.** Small fixes skip this. Specs and tickets stay in `.claude/work/`, never on GitHub. Tests are only for a grade, a save, or who can see what, and are written first (`tdd`).

## Where things stand

`docs/ROADMAP.md` (what is live and what is open) and `docs/status/` (one page per area with work left; its README says where a removed doc went).
