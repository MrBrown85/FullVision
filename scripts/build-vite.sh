#!/usr/bin/env bash
# The Vite build (docs/plans/vite-plan.md), into dist-vite/ or the folder named. scripts/build.sh, which Netlify runs,
# calls this for dist/ and then adds what only a deploy needs. The five pages and their bundles come from
# vite.config.mjs; the rest is copied here as written. tests/vite-build.test.js runs this into a folder of its own and
# fails if a page, or an address the app loads by text, is missing.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-dist-vite}"
rm -rf "$OUT"
npx vite build --outDir "$OUT"

# Each path is copied to the same place in the build.
copy() {
  for path in "$@"; do
    mkdir -p "$OUT/$(dirname "$path")"
    cp -R "$path" "$OUT/$path"
  done
}

# Pages with no entry module, and the files a page or the app names by address.
copy index.html launch.html privacy.html manifest.json s/manifest.json sw.js favicon.svg roster-template.csv
copy curriculum_data.js curriculum_by_course.json curriculum_crosswalk.json
copy vendor assets shared/handout-frame.html

# The files kept classic on purpose (es-modules-plan.md, "What stays classic"): the workers and what they load with
# importScripts, the scripts that run before the first paint, and the guard that speaks when an entry cannot run.
copy shared/audio-squeeze-{worker,opus,pcm,read,resample,stream,webm}.js
copy shared/scan-label-{worker,look}.js shared/transcribe-worker.js
copy shared/{sentry-init,motion-safety,device,entry-guard}.js

# Stylesheets the pages link as files (vite.config.mjs says why), and what the three copied pages load besides.
copy shared/{fonts,loading-screen,tokens}.css teacher/{qr-slips,styles}.css shared/link-nav.js

# The transcript engine's runtime (vendor/transformers/README.md): 14 MB of WebAssembly, too big for git, so it comes
# from the pinned npm package. (The model is fetched on Netlify only.)
if [ -f node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm ]; then
  cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm "$OUT/vendor/transformers/"
fi

# The help site, written straight into the build (help/ itself is left alone), with its pictures and videos.
node scripts/build-help.mjs --out "$OUT/help"
cp -R help/img "$OUT/help/"
if [ -d help/video ]; then cp -R help/video "$OUT/help/"; fi

# The service worker: a cache named for the commit, the install list (here from
# Vite's manifest, scripts/sw-precache.mjs), each file's fingerprint, and the release's name in each saved page.
CACHE_ID="${COMMIT_REF:-$(date +%s)}"
sed -i.bak "s/const CACHE_NAME = '[^']*';/const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';/" "$OUT/sw.js"
rm -f "$OUT/sw.js.bak"
node scripts/sw-precache.mjs "$OUT"
node scripts/sw-fingerprints.mjs "$OUT"
node scripts/sw-release-pages.mjs "$OUT"
grep -q '"/bundle/' "$OUT/sw.js"
# Checked: the cache's name, the fingerprints, and that name in each page the worker saves.
grep -q "const CACHE_NAME = 'fullvision-${CACHE_ID:0:12}';" "$OUT/sw.js"
grep -q "^const PRECACHE_FINGERPRINTS = {" "$OUT/sw.js"
for page in login.html launch.html teacher/app.html teacher-mobile/index.html; do
  grep -q "<meta name=\"fv-release\" content=\"fullvision-${CACHE_ID:0:12}\"" "$OUT/$page"
done
