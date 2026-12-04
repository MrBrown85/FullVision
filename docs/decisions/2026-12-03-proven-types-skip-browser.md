# Proven Types-Only Pull Requests Skip the Browser Tests (2026-12-03)

Colin, Dec 3: "proven types-only PRs may skip the browser tests".

1. A pull request skips the browser shards when `scripts/split/same-program.mjs --prove` passes on it in CI: every changed file is the same program (comments only), a declaration file, a doc, or a matching size limit. `browser-tests` still reports, so the required check passes.
2. The proof is not run, and the shards run, when the pull request changes the proof's own files (`scripts/split/same-program.mjs`, `scripts/size-limits.mjs`, `scripts/typecheck-ratchet.mjs`), `package.json`, `package-lock.json` or anything under `.github/`. A change never grades itself.
3. `main` runs every browser shard after every merge, as before, so a skipped pull request is still tested once it lands.
4. Why: type checking is mostly comment-only pull requests, and each one waited about 15 minutes for twelve browser machines that the proof shows cannot see a difference. GitHub runs 20 jobs at once on this plan, so the wait capped type-check work at 2–3 merges an hour.

What it does not change: the unit tests, type checks, the debt counts and every other check in `test-and-format` still run on every pull request. A pull request the proof fails on (any running code, HTML, CSS, a test fixture) runs the browser tests as before. Releases are unchanged.
