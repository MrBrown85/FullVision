# Proven Types-Only Pull Requests Skip the Browser Tests (2026-12-03)

Colin: "proven types-only PRs may skip the browser tests".

1. A pull request skips the browser shards when `scripts/split/same-program.mjs --prove` passes.
2. A change to the proof, `package*.json` or `.github/` never skips.
3. `main` still runs every shard after every merge.
4. Why: each waited 15 minutes for nothing.
