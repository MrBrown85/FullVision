# Mutation Testing

`scripts/mutate.mjs` plants one small bug at a time in `shared/calc.js` and reports which ones no unit test notices. It reports and never gates: `.github/workflows/mutation.yml` runs it weekly and by hand, in eight shards. How to run and read it: `docs/testing.md`, "Mutation testing".

- **Built and released:** the tool, resumable runs and sharding (#2727). A sample of 100 mutants (Dec 15 2026) left 7 alive, in `_isScoreMap` and `setActiveTerm`.
- **Not built:** the first full run on GitHub, and its shard times (they say whether eight shards fit GitHub's limit). Mutating `teacher/calc-scale.js` and `shared/grade-state.js`.
- **Waits on Colin:** the survivors go to him as a list. A test for one is a grade-math test (CLAUDE.md rule 2), so nothing here writes one.
