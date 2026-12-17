# Finished Docs Leave the Repo (2026-12-17)

Colin, Dec 17: the repo should be "clean enough for handoff", without "the AI bloat"; of the kinds offered, he chose finished docs in the repo to go. Git keeps every one (`git log --diff-filter=D -- docs/`).

1. **Releases are recorded on GitHub only.** A release is a merged pull request into `production`; `docs/releases/` is gone, and no pull request adds a release file. This supersedes point 1 of `2026-12-01-conflict-proof-shared-files.md` for releases.
2. **`docs/STATUS.md` is a short summary**: what is built, and a link to each feature with work left. A feature's file in `docs/status/` stays while something in it is not built, owed or waiting on Colin, and is deleted when the last of it is built and released, with its link.
3. **A plan in `docs/plans/` is deleted** when every slice it defines is built and released. A plan with work left, or one still cited as the design by code, stays.
4. **History docs go**: `codex.md` and `docs/backend-design/`.

## What it does not change

- `docs/DECISIONS.md` and this folder: every decision stays. A link to a deleted doc becomes its name with "(removed; in git history)".
- Code and test comments that name a deleted doc are left for a later pass.
- `docs/STATUS.md` is edited only when a feature's file is added or deleted, not by every change to a feature; two pull requests that do so on the same line still conflict there.
