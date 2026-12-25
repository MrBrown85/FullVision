#!/usr/bin/env bash
# What Netlify runs for the new web app's own site (app/netlify.toml): the build, then what writes a transcript out, which
# today's site has in its build too (scripts/build.sh). They come after, so the app doesn't keep them on every device.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=dist-app
npx vite build --config vite.app.config.mjs

# 14 MB of WebAssembly from the pinned npm package, and the model: downloaded and checked against pinned SHA-256s on
# Netlify, or here with FV_TRANSCRIBE_MODEL=1. A failed download is loud and leaves the model out; it never fails the build.
if [ "${NETLIFY:-}" = "true" ] || [ "${FV_TRANSCRIBE_MODEL:-}" = "1" ]; then
  cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm "$OUT/vendor/transformers/"
  node scripts/fetch-transcribe-model.mjs "$OUT"
fi
