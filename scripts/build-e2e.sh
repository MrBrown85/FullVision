#!/usr/bin/env bash
# Build dist/ and substitute the __SUPABASE_URL__ / __SUPABASE_KEY__ placeholders
# with syntactically-valid dummy values so the Supabase client initializes
# without error. E2E tests that need real auth behavior should use helpers.js
# `mockAuth`, which replaces the client with a fake before any RPC fires.
#
# Used by Playwright's webServer (playwright.config.js), which serves dist/
# through scripts/e2e-server.mjs. That server runs the production inject-env
# edge function, which also substitutes these placeholders and adds the nonce
# CSP; substituting here keeps dist/ usable with a plain static server too.
#
# Unset, FV_BUILD gives the build Netlify deploys: scripts/build.sh's dist/, the Vite build. FV_BUILD=old (or --old)
# gives dist-old/, the old build of source files (scripts/build-old.sh), for `FV_BUILD=old npx playwright test`;
# scripts/e2e-server.mjs reads the same switch. Any other value stops here.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD="${FV_BUILD:-}"
if [ "${1:-}" = --old ]; then BUILD=old; fi
case "$BUILD" in
  '') OUT=dist; bash "$ROOT/scripts/build.sh" ;;
  old) OUT=dist-old; bash "$ROOT/scripts/build-old.sh" ;;
  *) echo "FV_BUILD must be old or unset, not '$BUILD'." >&2; exit 2 ;;
esac
DUMMY_URL="https://e2e-test.supabase.co"
DUMMY_KEY="e2e-test-anon-key"

# -i.bak works with both GNU sed (Linux CI) and BSD sed (macOS); -i '' is BSD-only.
find "$ROOT/$OUT" -name "*.html" -exec sed -i.bak \
  "s|__SUPABASE_URL__|$DUMMY_URL|g; s|__SUPABASE_KEY__|$DUMMY_KEY|g" {} \;
find "$ROOT/$OUT" -name "*.html.bak" -delete

echo "E2E build ready at $OUT/ with dummy credentials substituted."
