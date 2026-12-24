# Saves Against a Real Database

The new web app, signed in, saving to a real database that is **not the live one**. Each test works the app's own screen, so the request is the shape the app sends, and reads the saved value back from the database, never from the screen.

They exist because a stand-in server says yes to anything. Twice it passed while the live database refused the save: students could not hand in work (Dec 10 2026), and no printed report's copy was kept for six weeks.

```bash
npm run test:saves                      # all of them
npm run test:saves -- -g "typed score"  # one
```

## Where It Saves

`where.js` picks the database from the environment, and refuses to start if the address or the key is the live project's.

| Set                                                 | Database                                                                                |
| --------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Nothing                                             | A throwaway PostgreSQL 17 on this computer, rebuilt from the repo, gone after the run   |
| `FV_SAVES_URL`, `FV_SAVES_KEY`, `FV_SAVES_PASSWORD` | A Supabase branch: its address, its publishable key, and the made-up teacher's password |

**On this computer** nothing needs a key or the internet. PostgreSQL 17's programs come from Postgres.app, or the folder `PG_BIN` names. The database is the real structure, with every function, rule and grant. Only the web server in front of it is made up (`local-api.js`: sign-in, and calls to functions and tables), so a branch is still the better proof of those. A request it doesn't know fails the test.

**On a Supabase branch,** once, in GitHub: Settings, Secrets and Variables, Actions.

| Kind     | Name                   | Where it comes from                                                                                          |
| -------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Secret   | `FV_SAVES_DB_PASSWORD` | Supabase, with the branch chosen at the top: Database, Settings, Reset Database Password. Letters and digits |
| Secret   | `FV_SAVES_PASSWORD`    | Made up here, for the made-up teacher. Used nowhere else                                                     |
| Variable | `FV_SAVES_URL`         | `https://<branch>.supabase.co`                                                                               |
| Variable | `FV_SAVES_KEY`         | The branch's publishable key: Settings, API Keys                                                             |

The workflow does the rest. A new branch comes up empty (Supabase replays the live project's migrations, and the first one changes a table made by hand), so `fill-branch.mjs` loads the live structure from the repo, checks its functions and grants against the baseline, makes the teacher's sign-in and runs `seed.sql`. It refuses the live project, and any database with tables it didn't make. It leaves out the rules on students' files, which no save test uses.

**When a migration changes the structure,** the branch's run goes red and says so. Reset the branch in Supabase; the next run fills it again.

No service-role key is used anywhere, and `where.js` refuses one: the tests read the database as the made-up teacher.

## In GitHub

`.github/workflows/real-saves.yml` runs after a merge to main, nightly and by hand, never on a pull request, and is not a required check. It runs on a throwaway database, and on the branch too once those four are set. A failure opens or updates one issue, `real-saves-failing`.

## Adding a Test

Only for a save where a grade, a comment or a student's work could be lost. Give it a value new to the run, read it back with `database.rows`, and see it fail once with the save broken. `saves.onSave` stands between the page and the database, for a save that is refused, slow or sent twice.
