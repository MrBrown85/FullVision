# FullVision

A gradebook and report writer for BC classroom teachers. It grades on the proficiency scale (Emerging, Developing, Proficient, Extending, with + and −) and in letters and percents for grades 10 to 12, against the BC curriculum's competencies.

It is live at [fullvision.ca](https://fullvision.ca). [Try Demo Mode](https://fullvision.ca/login.html?demo=1) opens a sample class with no account.

Only teachers have accounts. A student opens their own page with a printed card. There is no parent portal. Student data is stored in Canada.

## What It Does

- **Grade:** assessments, rubrics, quizzes, group work and a spreadsheet-style Gradebook.
- **See the work:** students hand in photos, PDFs, writing and recordings, and the teacher writes on them.
- **Report:** observations, term questionnaires, comments and printed progress reports.
- **Share:** each student's page shows their returned work, feedback, bulletins and reflections.
- **Work offline:** changes are kept on the device and sent when the internet is back.

How to use each part is on the help site, [fullvision.ca/help](https://fullvision.ca/help/), built from `help/articles/`.

## The Apps

| Who                            | What                      | Code                       |
| ------------------------------ | ------------------------- | -------------------------- |
| Teachers, on a computer        | React and TypeScript      | `app/`, `features/`, `ui/` |
| Teachers, on a phone           | A web page, in TypeScript | `teacher-mobile/`          |
| Teachers, on an iPhone         | SwiftUI                   | `ios/TeacherApp/`          |
| Students                       | A web page, in TypeScript | `s/`                       |
| Students, on an iPhone or iPad | SwiftUI                   | `ios/StudentApp/`          |

The Mac and iPad teacher apps in `ios/` are set aside. The computer app from before December 29 2026 is in `teacher/` and is out of use.

## How It Fits Together

```text
app/ + features/    teacher-mobile/    ios/TeacherApp/
              \            |            /
               door/     what a screen may read and save
                 |
               layer/    the device's copy, waiting changes, every grade a teacher sees
                 |
               Supabase  one call for a class: changes in, news out

s/ + ios/StudentApp/  ->  the student-submit function  ->  Supabase
```

The database is Supabase (PostgreSQL) in `ca-central-1`; the live tables and functions are in `database/`. Netlify serves the site. The full map is [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Run It

You need Node 24, which `.nvmrc` pins.

```bash
git clone https://github.com/MrBrown85/FullVision.git
cd FullVision
nvm install
npm ci
```

The computer app, in Demo Mode, needs no keys:

```bash
FV_LAYER=new npx vite --config vite.app.config.mjs
```

Open `http://localhost:8350/login.html?demo=1`.

The phone page and the student page:

```bash
FV_LAYER=new npm run dev
```

Open `http://localhost:8347/teacher-mobile/` or `http://localhost:8347/s/`. For the help site, run `node scripts/build-help.mjs` first, then open `http://localhost:8347/help/`.

`FV_LAYER=new` picks the data layer fullvision.ca runs on. Without it you get the older one.

## Check a Change

Run only the tests for what you changed. GitHub runs the rest on the pull request.

```bash
npx vitest run <the test files for your change>
FV_LAYER=new npx playwright test e2e/<your spec>.spec.js
npm run typecheck
npm run check:new
npm run format:check
```

The first browser test on a computer needs `npx playwright install`. What each check covers is in [docs/testing.md](docs/testing.md).

## Release

Work merges into `main`, which deploys nothing. A release is one pull request into `production`, which Netlify builds and serves. The `student-submit` and other functions in `supabase/functions/` are deployed on their own.

## Where Things Are

| Folder                         | What                                                                |
| ------------------------------ | ------------------------------------------------------------------- |
| `app/`, `features/`, `ui/`     | The computer app: its frame, a folder a page, shared parts          |
| `door/`, `data-api/`           | What a screen may read and save                                     |
| `layer/`                       | The data layer and the grades a teacher sees                        |
| `shared/`                      | Older code still in use, with the grades a student sees (`calc.ts`) |
| `teacher-mobile/`, `s/`        | The teacher's phone page, the student page                          |
| `ios/`                         | The iPhone, iPad and Mac apps                                       |
| `database/`                    | The live tables and functions, one file each                        |
| `migrations/`, `schema.sql`    | The old tables' history                                             |
| `supabase/functions/`          | The edge functions                                                  |
| `help/`                        | The help site's articles and pictures                               |
| `data/`                        | The BC curriculum and the Comment Bank                              |
| `tests/`, `e2e/`, `e2e-saves/` | Unit tests, browser tests, tests that save to a throwaway database  |
| `docs/`                        | Architecture, plans, decisions and reference                        |

## Read Next

1. [CLAUDE.md](CLAUDE.md): the rules for working here
2. [GLOSSARY.md](GLOSSARY.md): what each word means
3. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it is built
4. [docs/new-code.md](docs/new-code.md): where code goes, and what may import what
5. [docs/STATUS.md](docs/STATUS.md) and [docs/ROADMAP.md](docs/ROADMAP.md): what is built, and what is open
6. [docs/decisions/](docs/decisions/README.md): what was decided, and why ([DECISIONS.md](docs/DECISIONS.md) to 2026-11-30)

## License

All rights reserved. Proprietary software. See [LICENSE.md](LICENSE.md).
