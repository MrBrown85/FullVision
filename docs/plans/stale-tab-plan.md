# A Stale Tab Catches Up Before It Saves

Superseded by `docs/plans/two-tabs-design.md`, which describes the faults (F1 to F3) as they stand on Dec 17 2026 and the fix now designed. The first fix (PR 1263, commit `984d239a`) was closed on Nov 13 as unsound: writers that skipped the catch-up could still save a stale copy. Its tests, which describe the fault, are in that closed PR. This file's full text is in git history.
