#!/usr/bin/env bash
# What Netlify runs and publishes from dist/ (netlify.toml): the Vite build, scripts/build-vite.sh, since the switch.
# The browser specs run against the same folder (scripts/build-e2e.sh). The one
# argument is the folder to write.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist}"
bash scripts/build-vite.sh "$OUT"
# The computer app, on the same site.
bash scripts/build-new-site.sh "$OUT"
# The file that opens a scanned student card in the iPhone app.
node scripts/app-links.mjs "$OUT"

# The transcript model (scripts/fetch-transcribe-model.mjs): downloaded and checked against pinned SHA-256s on
# Netlify, or locally with FV_TRANSCRIBE_MODEL=1. CI's browser tests stand in for the model, so they skip the 77 MB.
# A failed download is loud and leaves the model out; it never fails the build.
if [ "${NETLIFY:-}" = "true" ] || [ "${FV_TRANSCRIBE_MODEL:-}" = "1" ]; then
  node scripts/fetch-transcribe-model.mjs "$OUT"
fi
