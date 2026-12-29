#!/usr/bin/env bash
# fullvision.ca from switch day: the new web app, on the new data layer, laid over today's build (scripts/build.sh). The
# student page, Help, Privacy, the front page, the owner's page and the teacher's phone app stay as that build made them;
# the teacher's pages for a computer go. A phone opens the phone app and signs in on the new page. Which address is whose: scripts/new-app-site.mjs.
#
#   FV_SITE=new bash scripts/build.sh [folder]
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$1"
NEW="$(mktemp -d)"
trap 'rm -rf "$NEW"' EXIT

FV_SITE=new FV_LAYER=new FV_TRIAL='' FV_APP_OUT="$NEW" FV_BESIDE="$OUT" npx vite build --config vite.app.config.mjs

# A page that is there would be served in place of the new one at its address.
rm "$OUT/login.html" "$OUT/teacher/app.html" "$OUT/sw.js"
# This site sends its headers from netlify.toml, and its pages' policy from inject-env.
rm "$NEW/_headers" "$NEW/404.html"
cp -R "$NEW/." "$OUT/"

# Names the release, as today's worker does, so a check can see that it is out (.github/workflows/live-site.yml).
RELEASE="${COMMIT_REF:-$(date +%s)}"
echo "// fullvision-${RELEASE:0:12}" >> "$OUT/sw.js"
