#!/usr/bin/env bash
set -euo pipefail
rm -rf dist
mkdir -p dist

# Root-level public files
cp index.html launch.html login.html login.css login-auth.js privacy.html health.html dist/
cp manifest.json sw.js dist/
cp favicon.svg dist/
cp curriculum_data.js curriculum_by_course.json curriculum_crosswalk.json dist/
cp roster-template.csv dist/

# App directories
cp -r teacher teacher-mobile shared vendor dist/

# The transcript engine's runtime (vendor/transformers/README.md): 14 MB of
# WebAssembly, too big for git, so it comes from the pinned npm package.
if [ -f node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm ]; then
  cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm dist/vendor/transformers/
else
  echo "!!! onnxruntime-web is not installed: transcripts will not be available in this build" >&2
fi

# The transcript model (scripts/fetch-transcribe-model.mjs): downloaded and
# checked against pinned SHA-256s on Netlify, or locally with
# FV_TRANSCRIBE_MODEL=1. CI's browser tests stand in for the model, so they
# skip the 77 MB. A failed download is loud and leaves the model out; it never
# fails the build.
if [ "${NETLIFY:-}" = "true" ] || [ "${FV_TRANSCRIBE_MODEL:-}" = "1" ]; then
  node scripts/fetch-transcribe-model.mjs dist
fi

# The splash page's screenshots (index.html)
cp -r assets dist/

# The student phone page (fullvision.ca/s/#CODE)
cp -r s dist/

# The help site (fullvision.ca/help): pages built from help/articles/*.md.
# The built pages aren't in the repo; only the Markdown and pictures are.
node scripts/build-help.mjs
mkdir -p dist/help
cp -r help/img help/fragments help/*.html help/index.json dist/help/
# The tutorial videos and their posters (scripts/help-video/build.mjs).
if [ -d help/video ]; then cp -r help/video dist/help/; fi

# A fresh service-worker cache per deploy: name it after the commit Netlify
# is building (COMMIT_REF), falling back to the build time elsewhere.
CACHE_ID="${COMMIT_REF:-$(date +%s)}"
sed -i.bak "s/const CACHE_NAME = '[^']*';/const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';/" dist/sw.js
rm -f dist/sw.js.bak
grep -q "const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';" dist/sw.js

# Each page that runs a module gets a <link rel="modulepreload"> for it and for every
# file it imports, at any depth (scripts/modulepreload.mjs), so the browser fetches
# the whole module graph at once. Written here only: no list is kept in the source.
node scripts/modulepreload.mjs dist
grep -q '<link rel="modulepreload" href="/shared/html.js" />' dist/teacher/app.html

# The precache list gets every file the pages load by a tag, and every file a module
# among them imports (scripts/sw-precache.mjs), so sw.js names only what no page does.
node scripts/sw-precache.mjs dist
grep -q '"/shared/data.js"' dist/sw.js

# Each precached file's fingerprint, so the new worker copies unchanged files
# from the previous cache instead of downloading them (scripts/sw-fingerprints.mjs).
node scripts/sw-fingerprints.mjs dist
grep -q "^const PRECACHE_FINGERPRINTS = {" dist/sw.js

# Each page the worker saves names this release, the same name as the cache
# (scripts/sw-release-pages.mjs). The worker answers a file from its saved
# copy only for a page that names its own release (sw.js, RELEASE_TAG).
node scripts/sw-release-pages.mjs dist
for page in login.html launch.html teacher/app.html teacher-mobile/index.html; do
  grep -q "<meta name=\"fv-release\" content=\"fullvision-${CACHE_ID:0:12}\"" "dist/$page"
done
