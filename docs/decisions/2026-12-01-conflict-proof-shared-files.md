# Lists Pull Requests Add To Are One File per Entry (2026-12-01)

Superseded by `2026-12-17-finished-docs-leave-the-repo.md` (point 1: releases are on GitHub only, and `docs/STATUS.md` links the features with work left).

Colin: split every list that makes two pull requests conflict.

1. **`docs/STATUS.md`**: one file per feature in `docs/status/`.
2. **`migrations/local-test/README.md`**: each rehearsal in `migrations/local-test/sections/`.
3. **The size baselines**: `tests/size-baseline/<its path>.json`.
4. **`types/globals.d.ts`**: a file's globals in `types/globals/<its path>.d.ts`.
5. **`docs/ARCHITECTURE.md`'s boot list** is bullets; paragraphs break after each clause.
6. `tests/docs-sync.test.js` and `tests/globals-split.test.js` fail if an entry goes back in a retired list.
