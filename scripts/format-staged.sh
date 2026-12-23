#!/usr/bin/env bash
# Formats the staged files with prettier and stages them again (.githooks/pre-commit, `npm run format:staged`).
# A file with edits that are not staged is left alone: staging it again would commit those too. Never stops a commit:
# CI checks the format of every changed file.
set -u
cd "$(git rev-parse --show-toplevel)" || exit 0
names() { git -c core.quotePath=false diff --name-only "$@" | sort; }
files=$(comm -23 <(names --cached --diff-filter=ACMR) <(names))
[ -z "$files" ] && exit 0
printf '%s\n' "$files" | tr '\n' '\0' |
  xargs -0 npx --offline --no-install prettier --write --ignore-unknown --log-level warn
printf '%s\n' "$files" | tr '\n' '\0' | xargs -0 git add --
exit 0
