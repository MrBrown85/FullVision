#!/usr/bin/env bash
# Builds vendor/opus/opus.wasm from Xiph's libopus source (slice A12 of docs/plans/audio-submissions-plan.md;
# vendor/opus/README.md). Everything is pinned, so the same inputs give the same file:
#   - libopus 1.5.2, the release tarball from downloads.xiph.org, checked against Xiph's own SHA256SUMS.txt;
#   - Emscripten 4.0.15 (emsdk at the same tag), given as EMSDK or fetched into the work folder;
#   - fixed flags: -O3, a standalone module with no filesystem and no environment, exporting only the calls
#     shared/audio-squeeze-opus.js makes (and the four ctl wrappers in scripts/opus/glue.c).
# Usage: scripts/build-opus-wasm.sh [work-folder]   (prints the output's path and SHA-256)
# Run by .github/workflows/build-opus-wasm.yml (by hand, not on every push). Copy the output to
# vendor/opus/opus.wasm and record its SHA-256 in vendor/opus/README.md; tests/opus-wasm-pin.test.js checks it.
set -euo pipefail

OPUS_VERSION=1.5.2
OPUS_SHA256=65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1
EMSDK_VERSION=4.0.15
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${1:-$(mktemp -d)}"
mkdir -p "$WORK"
cd "$WORK"

if [ -z "${EMSDK:-}" ]; then
  [ -d emsdk ] || git clone --depth 1 --branch "$EMSDK_VERSION" https://github.com/emscripten-core/emsdk.git emsdk
  ./emsdk/emsdk install "$EMSDK_VERSION"
  ./emsdk/emsdk activate "$EMSDK_VERSION"
  EMSDK="$WORK/emsdk"
fi
# shellcheck disable=SC1091
source "$EMSDK/emsdk_env.sh" >/dev/null
emcc --version | head -1

TARBALL="opus-$OPUS_VERSION.tar.gz"
[ -f "$TARBALL" ] || curl -fsSL -o "$TARBALL" "https://downloads.xiph.org/releases/opus/$TARBALL"
echo "$OPUS_SHA256  $TARBALL" | shasum -a 256 -c -
rm -rf "opus-$OPUS_VERSION"
tar xzf "$TARBALL"
cd "opus-$OPUS_VERSION"

# Plain C: no run-time CPU detection, no intrinsics, no stack protector, no programs or documentation.
emconfigure ./configure --disable-shared --enable-static --disable-extra-programs --disable-doc \
  --disable-intrinsics --disable-rtcd --disable-stack-protector --disable-hardening CFLAGS="-O3" >/dev/null
emmake make -j4 >/dev/null

EXPORTS='["_opus_strerror","_opus_encoder_get_size","_opus_encoder_init","_opus_encode","_opus_encoder_ctl_set","_opus_encoder_ctl_get","_opus_decoder_get_size","_opus_decoder_init","_opus_decode","_opus_decoder_ctl_set","_opus_decoder_ctl_get","_malloc","_free"]'
emcc -O3 -Iinclude "$ROOT/scripts/opus/glue.c" .libs/libopus.a \
  -sSTANDALONE_WASM=1 --no-entry -sFILESYSTEM=0 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=4MB \
  -sEXPORTED_FUNCTIONS="$EXPORTS" -sERROR_ON_UNDEFINED_SYMBOLS=1 \
  -o "$WORK/opus.wasm"

echo "built: $WORK/opus.wasm"
echo "sha256: $(shasum -a 256 "$WORK/opus.wasm" | cut -d' ' -f1)"
echo "bytes: $(wc -c < "$WORK/opus.wasm" | tr -d ' ')"
