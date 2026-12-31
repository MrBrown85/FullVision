# Setting Up FullVision

From nothing to a running app and passing tests. Followed line by line on a fresh clone on Dec 31 2026, on a Mac. No step needs a key, a password or the live database.

## Run It

You need Git and Node 24 (`.nvmrc`; 26 works too).

```bash
git clone https://github.com/MrBrown85/FullVision.git
cd FullVision
npm ci
FV_LAYER=new npx vite --config vite.app.config.mjs
```

Open `http://localhost:8350/login.html?demo=1`: the computer app, in Demo Mode, with a made-up class.

The phone page, the student page and Help are served apart:

```bash
node scripts/build-help.mjs
FV_LAYER=new npm run dev
```

- **Phone page:** make the window as narrow as a phone, then open `http://localhost:8347/login.html?demo=1`.
- **Student page:** `http://localhost:8347/s/#demo-card`. Any code opens the sample card.
- **Help:** `http://localhost:8347/help/`.

## Test It

```bash
npx playwright install chromium      # once, for the browser tests
npm run typecheck
npm run check:new
npx vitest run layer                 # any folder or file
FV_LAYER=new npx playwright test e2e/new-app-demo-left-early.spec.js
```

Run only the tests for what you changed; GitHub runs them all ([`testing.md`](testing.md)).

**With a database.** These make a PostgreSQL 17 of their own on your computer and throw it away. They need its programs: install [Postgres.app](https://postgresapp.com), or name the folder, such as `PG_BIN=/usr/lib/postgresql/17/bin`.

```bash
node --test database/tests/exchange.test.mjs             # the live tables and their rules
npm run test:saves:new -- -g "typed score"               # the app, saving to it
```

**The iPhone apps** need a Mac with Xcode: [`../ios/README.md`](../ios/README.md).

## Traps

- **`FV_LAYER=new` is what fullvision.ca runs on.** Leave it out and you get the data layer it replaced.
- **"Could Not Open" on the phone page:** it was opened before Demo Mode. Go through `login.html?demo=1` first.
- **"Failed to run dependency scan … virtual:help-articles"** as Vite starts: harmless.
- **A test sees another copy's app:** Playwright reuses whatever is on its port. Give each checkout its own: `PORT=8361` for the browser tests, `PORT=9467` for the saves, `FV_DATABASE_PORT=55392` for the database tests.
- **"PostgreSQL did not start":** a run that was stopped may have left its server on port 55317. Find it with `lsof -i :55317` and stop it.
- **Browser tests in Safari's engine** need `npx playwright install webkit`.
- **`npm ci` turns on hooks:** each commit formats what is staged and checks its types.
- **Signing in for real** uses the live database: `.env` (`.env.example`) and `npm run dev:local`. Never for a test.

## Then

[`../CLAUDE.md`](../CLAUDE.md) (the rules here), [`../GLOSSARY.md`](../GLOSSARY.md) (the words), [`ARCHITECTURE.md`](ARCHITECTURE.md) (the map). If something is lost: [`restore.md`](restore.md).
