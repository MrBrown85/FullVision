# libopus, built here as WebAssembly, for squeezing recordings

The Opus encoder and decoder from Xiph's libopus, compiled to WebAssembly by `scripts/build-opus-wasm.sh` from the
pinned release below. `shared/audio-squeeze-opus.js` loads it in the squeeze worker (`shared/audio-squeeze-worker.js`,
slice A12 of the audio plan, in git under `before-lean`), never in a page, the first time a recording is squeezed:

- to encode a recording as Opus where the browser has no Opus encoder of its own (WebCodecs `AudioEncoder`:
  Chrome and Edge 94, Firefox 130, Safari 26), and
- to decode a stored Opus recording for a device that cannot play Opus (Safari before 17.4, on an iPhone, an iPad
  or a Mac).

Licence: BSD-3-Clause (`LICENSE-libopus`, Xiph.Org's `COPYING`, with its royalty-free patent licences), on the list
this app allows (BSD, MIT, Apache). The four small wrappers in `scripts/opus/glue.c` are this repository's own.

## How this file was made

- Source: libopus **1.5.2**, `https://downloads.xiph.org/releases/opus/opus-1.5.2.tar.gz`, SHA-256
  `65c1d2f78b9f2fb20082c38cbe47c951ad5839345876e46941612ee87f9a7ce1` (Xiph's `SHA256SUMS.txt`; the script checks it).
- Compiler: Emscripten **4.0.15** (emsdk at tag `4.0.15`).
- Flags: `-O3`, a standalone module (`-sSTANDALONE_WASM --no-entry`), no filesystem, memory that grows, and only
  these exports: `opus_strerror`, `opus_encoder_get_size`, `opus_encoder_init`, `opus_encode`,
  `opus_encoder_ctl_set/get`, `opus_decoder_get_size`, `opus_decoder_init`, `opus_decode`,
  `opus_decoder_ctl_set/get`, `malloc`, `free`. libopus configured with no intrinsics, no run-time CPU detection,
  no stack protector and no programs.
- Built Dec 1 2026 on a Mac (macOS, Apple silicon) in 41 s, and again in a fresh folder: the same bytes both times.
- SHA-256 of `opus.wasm` as committed: `0168d93228ada69b8cc12ec4bf7aafc0c459c8169299f32b81482fbe72fe3842`
  (310,170 bytes). `tests/opus-wasm-pin.test.js` checks the file against this line.
- Its one import is `env.emscripten_notify_memory_growth`; the loader gives every import an empty function.

To check it, run the workflow **Build libopus WebAssembly** (`.github/workflows/build-opus-wasm.yml`, by hand): it
runs the same script on GitHub's Linux and prints the SHA-256 in the run's summary. Emscripten's output is meant
to be the same on every host; if Linux gives other bytes, use the workflow's file and record its SHA-256 here.

## Why build it, not take a package

The first version of this slice used `@evan/opus` 1.0.3's prebuilt `wasm/opus.wasm` (MIT, 2024). Its repository
publishes no build script, so what was in it could not be read from source. The review asked for a file built
from Xiph's release by a script kept here, and this is that file. The other packages looked at (opus-recorder,
opus-encdec, opusscript, opus-media-recorder, opus-decoder) are older, larger, or decode only.

## How it runs under the Content Security Policy

The page's policy is unchanged and has no `'wasm-unsafe-eval'`. The module is compiled in a same-origin worker
(`worker-src 'self'`): Netlify's edge function adds no policy to `.js` files, so the worker may compile it.
`e2e/audio-squeeze.spec.js` runs it under the live site's headers in Chromium and WebKit with no policy report.

## Offline

`sw.js` precaches the worker's small files but not `opus.wasm` (310 KB): a visitor who never records never
downloads it. It is fetched the first time a recording is squeezed with libopus, and kept like any file used once.

## Refreshing

1. Change `OPUS_VERSION` and `OPUS_SHA256` (from Xiph's `SHA256SUMS.txt`), or `EMSDK_VERSION`, in
   `scripts/build-opus-wasm.sh`. Pick releases at least two weeks old.
2. Run the script (or the workflow), copy its `opus.wasm` here, and write its SHA-256 above.
3. Run `npx vitest run tests/audio-squeeze-*.test.js tests/opus-wasm-pin.test.js` and
   `npx playwright test e2e/audio-squeeze*.spec.js`, in WebKit too (`FV_WEBKIT=1 … --project=webkit-student`).
