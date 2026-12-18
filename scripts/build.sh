#!/usr/bin/env bash
# What Netlify runs and publishes from dist/ (netlify.toml): the Vite build, scripts/build-vite.sh, since the switch
# (docs/plans/vite-plan.md, slice 5). The browser specs run against the same folder (scripts/build-e2e.sh). The one
# argument is the folder to write.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist}"
bash scripts/build-vite.sh "$OUT"

# The transcript model (scripts/fetch-transcribe-model.mjs): downloaded and checked against pinned SHA-256s on
# Netlify, or locally with FV_TRANSCRIBE_MODEL=1. CI's browser tests stand in for the model, so they skip the 77 MB.
# A failed download is loud and leaves the model out; it never fails the build.
if [ "${NETLIFY:-}" = "true" ] || [ "${FV_TRANSCRIBE_MODEL:-}" = "1" ]; then
  node scripts/fetch-transcribe-model.mjs "$OUT"
fi

# The old source tree at its old addresses, for the switch release only: a tab still open on the release before it
# may ask for a file it has not loaded yet (a screen loaded on demand), and that address must still answer. Every
# file of the four app folders the Vite build does not already have is copied as written, after the worker's install
# list is final, so none is on it; the build fails if one is. A .ts file is carried as the .js it was
# (scripts/source-as-js.mjs). .vite/carried.txt lists them
# (scripts/e2e-build.mjs reads it). Slice 6 removes this block a week after the release.
find teacher teacher-mobile shared s login.css -type f | sort | while read -r file; do
  if [ ! -e "$OUT/$file" ]; then
    mkdir -p "$OUT/$(dirname "$file")"
    cp "$file" "$OUT/$file"
    echo "${file/%.ts/.js}"
  fi
done > "$OUT/.vite/carried.txt"
node scripts/source-as-js.mjs "$OUT"
if grep -F -f <(sed 's|.*|"/&"|' "$OUT/.vite/carried.txt") "$OUT/sw.js"; then
  echo "build.sh: the worker's install list names a carried source file (above)." >&2
  exit 1
fi
