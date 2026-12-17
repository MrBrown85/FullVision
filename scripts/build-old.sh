#!/usr/bin/env bash
# The old build: the source tree copied as written, each file under its own address. Netlify ran this as
# scripts/build.sh until the switch to the Vite build (docs/plans/vite-plan.md, slice 5); nothing deploys it now. It is
# kept until slice 6 so the browser specs can still run against it (FV_BUILD=old, into dist-old/;
# .github/workflows/old-build.yml nightly) and e2e/sw-upgrade.spec.js can move an installed app from it to the Vite
# build and back. The one argument is the folder to write.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist-old}"
rm -rf "$OUT"
mkdir -p "$OUT"

# Root-level public files
cp index.html launch.html login.html login.css privacy.html health.html "$OUT"/
cp manifest.json sw.js "$OUT"/
cp favicon.svg "$OUT"/
cp curriculum_data.js curriculum_by_course.json curriculum_crosswalk.json "$OUT"/
cp roster-template.csv "$OUT"/

# App directories
cp -r teacher teacher-mobile shared vendor "$OUT"/

# The transcript engine's runtime (vendor/transformers/README.md): 14 MB of
# WebAssembly, too big for git, so it comes from the pinned npm package.
if [ -f node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm ]; then
  cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm "$OUT"/vendor/transformers/
else
  echo "!!! onnxruntime-web is not installed: transcripts will not be available in this build" >&2
fi

# The splash page's screenshots (index.html)
cp -r assets "$OUT"/

# The student phone page (fullvision.ca/s/#CODE)
cp -r s "$OUT"/

# The app's .ts files as .js, which a browser can run, at the addresses they had before the rename.
node scripts/source-as-js.mjs "$OUT"

# The help site (fullvision.ca/help): pages built from help/articles/*.md.
# The built pages aren't in the repo; only the Markdown and pictures are.
node scripts/build-help.mjs
mkdir -p "$OUT"/help
cp -r help/img help/fragments help/*.html help/index.json "$OUT"/help/
# The tutorial videos and their posters (scripts/help-video/build.mjs).
if [ -d help/video ]; then cp -r help/video "$OUT"/help/; fi

# A fresh service-worker cache per deploy: name it after the commit Netlify
# is building (COMMIT_REF), falling back to the build time elsewhere.
CACHE_ID="${COMMIT_REF:-$(date +%s)}"
sed -i.bak "s/const CACHE_NAME = '[^']*';/const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';/" "$OUT"/sw.js
rm -f "$OUT"/sw.js.bak
grep -q "const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';" "$OUT"/sw.js

# Each page that runs a module gets a <link rel="modulepreload"> for it and for every
# file it imports, at any depth (scripts/modulepreload.mjs), so the browser fetches
# the whole module graph at once. Written here only: no list is kept in the source.
node scripts/modulepreload.mjs "$OUT"
grep -q '<link rel="modulepreload" href="/shared/html.js" />' "$OUT"/teacher/app.html

# The precache list gets every file the pages load by a tag, and every file a module
# among them imports (scripts/sw-precache.mjs), so sw.js names only what no page does.
node scripts/sw-precache.mjs "$OUT"
grep -q '"/shared/data.js"' "$OUT"/sw.js

# Each precached file's fingerprint, so the new worker copies unchanged files
# from the previous cache instead of downloading them (scripts/sw-fingerprints.mjs).
node scripts/sw-fingerprints.mjs "$OUT"
grep -q "^const PRECACHE_FINGERPRINTS = {" "$OUT"/sw.js

# Each page the worker saves names this release, the same name as the cache
# (scripts/sw-release-pages.mjs). The worker answers a file from its saved
# copy only for a page that names its own release (sw.js, RELEASE_TAG).
node scripts/sw-release-pages.mjs "$OUT"
for page in login.html launch.html teacher/app.html teacher-mobile/index.html; do
  grep -q "<meta name=\"fv-release\" content=\"fullvision-${CACHE_ID:0:12}\"" "$OUT/$page"
done
