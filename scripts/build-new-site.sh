#!/usr/bin/env bash
# The computer app, laid over the rest of fullvision.ca (scripts/build.sh, which runs this). The
# student page, Help, Privacy, the front page, the owner's page and the teacher's phone app stay as that build made them.
# A phone opens the phone app and signs in on the new page. Which address is whose: scripts/new-app-site.mjs.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$1"
NEW="$(mktemp -d)"
trap 'rm -rf "$NEW"' EXIT

FV_TRIAL='' FV_APP_OUT="$NEW" FV_BESIDE="$OUT" npx vite build --config vite.app.config.mjs

# A page that is there would be served in place of the new one at its address.
rm "$OUT/login.html" "$OUT/sw.js"
# This site sends its headers from netlify.toml, and its pages' policy from inject-env.
rm "$NEW/_headers" "$NEW/404.html"
cp -R "$NEW/." "$OUT/"

# Names the release, as today's worker does, so a check can see that it is out (.github/workflows/live-site.yml).
RELEASE="${COMMIT_REF:-$(date +%s)}"
echo "// fullvision-${RELEASE:0:12}" >> "$OUT/sw.js"
