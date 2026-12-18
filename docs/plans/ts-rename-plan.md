# Plan: The App's Files Become TypeScript (`.ts`)

The last step of item 2 in `docs/decisions/2026-12-11-stack-for-one-owner-and-agents.md`. The full plan is in git history.

**Built, not released (Dec 17 2026):** step 0, `npm run dev` on Vite's dev server and a helper that finds an app file as `.js` or `.ts` (#2786); steps 1 to 3 in one pull request, 728 files renamed by `scripts/types/to-ts.mjs` and proven by `scripts/types/prove-ts.mjs` (strip the types, compare with the old `.js`, comments aside), CI and Prettier covering `.ts` (#2796); the browser specs after the rename (#2797). About 15 files stay `.js` because the browser loads them by address unbuilt: the workers and what they load, the three scripts before the first paint, and the data banks and the sample class.

**Left:**

- Release it. Delete this file after that release.
- The builds that serve source files serve them as `.js` with the types stripped (`scripts/source-as-js.mjs`) until slice 6 of `docs/plans/vite-plan.md` removes them.
- Next, and not in this plan: replace the `any` labels (7,058 on Dec 16).
