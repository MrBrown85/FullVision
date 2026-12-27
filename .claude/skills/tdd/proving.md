# Proving a Test on Code That Already Exists

`scripts/prove.mjs` breaks one line of the app, sees the test catch it, puts the line back and keeps a record in `proofs/`. The commands are in `docs/testing.md`.

- Commit the app file first. Break the line the test's title names. One fault for each claim: a title with "and" needs two.
- It must fail on the check about the stored value, the grade or the access. If a form stayed open, an element was missing or the run hung, the test is weaker than its title: strengthen it and prove it again.
- "Not proved: the test stayed green" means the test cannot fail for that line. Rewrite the test, not the fault.
- Commit the `proofs/` file with the test. Tick a checklist line (`--checklist "<page>-parity <line>"`) only then.

Report, for each test: which of the three it holds, the line broken, the check that failed, and what it does not prove (Demo Mode only, a pretend server, one device).

To judge someone else's tests, run `npm run prove -- --check`, read the ones marked "proved, read by a person", then `--replay` a sample.
