# The "No Bundler" Rule Is Removed (2026-12-10)

Colin, Dec 10: "remove the 'no bundler' rule". Earlier the same day, on when to add one: "ok, so wait until modules are built before we build the bundler".

1. **"No bundler" is no longer a rule.** `CLAUDE.md` said the front end is "plain JavaScript, no bundler", and plans read that as a limit (`docs/plans/es-modules-plan.md`, "Still no bundler"). It now describes how things stand today and nothing more.
2. **Nothing is added yet.** A bundler reads what each file says it uses, so it waits for the move to ES modules to finish. Whether to add one, and which, is decided then, as its own decision with its own plan.
3. **Why it came up.** A first visit, and the first visit after each release, downloads about 9.5 MB of script in 487 files, as written. Repeat visits open from the copy the service worker keeps and are fast. Sending a few packed files is the usual practice; the app does three of six such practices today (compressing, the saved copy, loading heavy parts on demand) and not the other three (minifying, bundling, measuring real devices).
4. **Minifying is separate.** It does not need modules and may be done before a bundler.

What it does not change: the move to ES modules and its slices; the service worker and the saved copy; the rule that every feature works in Demo Mode; anything a teacher sees.
