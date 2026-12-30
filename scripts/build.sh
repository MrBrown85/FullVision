#!/usr/bin/env bash
# What Netlify runs and publishes from dist/ (netlify.toml): the Vite build, scripts/build-vite.sh, since the switch
# (docs/plans/vite-plan.md, slice 5). The browser specs run against the same folder (scripts/build-e2e.sh). The one
# argument is the folder to write.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist}"
# Without FV_SITE=new there is no computer app: every address of it would be Page Not Found.
if [ "${NETLIFY:-}" = "true" ] && [ "${FV_SITE:-}" != "new" ]; then
  echo "Stopped: FV_SITE is not \"new\", so this site would have no computer app. netlify.toml sets it under [build.environment]." >&2
  exit 1
fi
# From switch day the phone app is on the new data layer too (scripts/new-door.mjs).
if [ "${FV_SITE:-}" = "new" ]; then export FV_LAYER=new; fi
bash scripts/build-vite.sh "$OUT"

# From switch day (netlify.toml sets it): the computer app, on the same site.
if [ "${FV_SITE:-}" = "new" ]; then bash scripts/build-new-site.sh "$OUT"; fi

# The transcript model (scripts/fetch-transcribe-model.mjs): downloaded and checked against pinned SHA-256s on
# Netlify, or locally with FV_TRANSCRIBE_MODEL=1. CI's browser tests stand in for the model, so they skip the 77 MB.
# A failed download is loud and leaves the model out; it never fails the build.
if [ "${NETLIFY:-}" = "true" ] || [ "${FV_TRANSCRIBE_MODEL:-}" = "1" ]; then
  node scripts/fetch-transcribe-model.mjs "$OUT"
fi
