# The "No Bundler" Rule Is Removed (2026-12-10)

Colin, Dec 10: "remove the 'no bundler' rule".

1. **"No bundler" is no longer a rule.** `CLAUDE.md`'s "no bundler" now describes how things stand, not a limit.
2. **Nothing is added yet.** It waits for ES modules ("wait until modules are built before we build the bundler"). Whether to add one, and which, is its own decision then.
3. **Why it came up.** First visits, and the first after each release, download about 9.5 MB of script in 487 files.
4. **Minifying is separate.** It does not need modules and may come before a bundler.
