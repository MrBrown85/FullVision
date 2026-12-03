# Type-Check the Rest

Every file type-checked, then the biggest files cut where the cut is clean. Plan: `docs/plans/typecheck-rest-plan.md` (its "Picking this up in a new session" says how to start). Colin, Nov 29 2026: "For everything we do from now on, there must be type checking."

- **Where it stands (Dec 2 2026):** planned and reviewed; nothing built, and no run has started. 106 files are still on `notYetChecked` in `scripts/typecheck-ratchet.json`, with 6,540 errors measured at `30426cd7` (6,531 on Dec 1 at `e33ae954`).
- **Next:** step 1 of Phase 1 (declarations, a list per lane, the proof tool), alone, before anything else. Main's browser run is green and no pull request is open, so nothing is in its way.
- **Left out of the first run:** the seven files `claude/missing-counts-as` changes, which takes out the Data layer and App frame areas until that branch has a pull request and lands.
- **Waiting for Colin:** nothing yet. Fixes that change what anyone sees, a grade or what is saved will wait here as draft pull requests.
- **Not built:** all of it.
