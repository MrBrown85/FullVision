# Finished Docs Leave the Repo (2026-12-17)

Colin, Dec 17: "There's far too much text for us to be effective or efficient together going forward." Finished docs leave the repo. Git keeps every one (`git log --diff-filter=D -- docs/`).

1. **Releases are recorded on GitHub only.** A release is a merged pull request into `production`; `docs/releases/` is gone, and no pull request adds a release file. This supersedes point 1 of `2026-12-01-conflict-proof-shared-files.md` for releases.
2. **`docs/STATUS.md` is a short summary**: what is built, and a link to the `docs/status/` folder, not to each file in it (Colin, Dec 17), so adding or deleting a feature's file touches no shared line. A feature's file stays while something in it is not built, owed or waiting on Colin, and is deleted when the last of it is built and released.
3. **A plan in `docs/plans/` is deleted** when every slice it defines is built and released. A plan with work left, or one still cited as the design by code, stays.
4. **History docs go**: `codex.md` and `docs/backend-design/`.

## What it does not change

- `docs/DECISIONS.md` and this folder: every decision stays. A link to a deleted doc becomes its name with "(removed; in git history)".
- Code and test comments that name a deleted doc are left for a later pass.
