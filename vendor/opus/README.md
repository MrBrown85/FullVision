# libopus, as WebAssembly, for squeezing recordings

The Opus encoder and decoder from Xiph's libopus, compiled to WebAssembly and published on npm as `@evan/opus`.
`shared/audio-squeeze-opus.js` loads it in the squeeze worker (`shared/audio-squeeze-worker.js`, slice A12 of
`docs/plans/audio-submissions-plan.md`), never in a page:

- to encode a recording as Opus where the browser has no Opus encoder of its own (WebCodecs `AudioEncoder`:
  Chrome and Edge 94, Firefox 130, Safari 26), and
- to decode a stored Opus recording for a device that cannot play Opus (Safari before 17.4, on an iPhone, an iPad or a Mac).

Licences: the binding is MIT (`LICENSE`, Copyright 2021-present evanwashere); libopus is BSD-3-Clause
(`LICENSE-libopus`, Xiph.Org's `COPYING`, with its royalty-free patent licences). Both are on the list this app
allows (BSD, MIT, Apache).

## Version

- Package: `@evan/opus` **1.0.3** (published 2024-02-11)
- Tarball: https://registry.npmjs.org/@evan/opus/-/opus-1.0.3.tgz
- Integrity (npm registry): `sha512-ADfwIad83W1LuiZDNMjDMDNQRsPz8rj5xnDLExhVWTnA5wGJCLntOn12Ir5rxGBqdfo10QhnNVdd2+gXiZ6xCg==`
- SHA-256 of the tarball: `c8c585097240eec407948b74612b95d4efed95934d14376a27ffd655a57d511f`
- SHA-256 of `opus.wasm` as copied: `d946657d3817d64e852462bcef490ad9fa3f54eb41fe7dd9048f185661f7c386`
- `LICENSE-libopus`: https://raw.githubusercontent.com/xiph/opus/main/COPYING (fetched Dec 1 2026)

## What was copied

| Here | From the package | Why |
| --- | --- | --- |
| `opus.wasm` (331 KB) | `wasm/opus.wasm` | libopus, byte for byte. Its exports are libopus's own C calls (`opus_encoder_init`, `opus_encode`, `opus_encoder_ctl_set/get`, `opus_decoder_init`, `opus_decode`, `malloc`, `free`); its imports are five empty stubs (`fd_seek`, `fd_write`, `fd_close`, `proc_exit`, `emscripten_notify_memory_growth`). |
| `LICENSE` | `LICENSE` | MIT. |

Not copied: the package's JavaScript (`lib.js`, `wasm/index.js` read the file with Node's `fs`), its SIMD build
(`wasm/simd.wasm`: no faster here, 10 minutes encode in 1.5 s either way, and not every iPhone this app serves has
WebAssembly SIMD), and the native Node builds. `shared/audio-squeeze-opus.js` calls the exports directly.

## Why this one

Chosen Dec 1 2026 against the other WebAssembly Opus builds on npm, by licence, size and upkeep:
`opus-recorder` 8.0.5 (MIT, last published 2022, a whole Ogg recorder built around its own worker),
`opus-encdec` 0.1.1 (MIT, 2022, 5 MB), `opusscript` 0.1.1 (MIT, 2023, Emscripten glue written for Node),
`opus-media-recorder` 0.8.0 (MIT, 2022), and `opus-decoder` 0.7.12 (MIT, maintained, but a decoder only).
`@evan/opus` is the smallest that encodes and decodes, a plain module with no glue to vet, last published 2024.

What it does not have: the repository publishes no build script for the WebAssembly, so the libopus version and
build settings cannot be read from the source. What was checked instead: the file is the registry's (the
integrity above), it encodes at the setting this app uses (Opus, 48 kHz, mono, 32 kbps, a 312-sample look-ahead),
and its output decodes in the browsers' own Opus decoders (Chromium and WebKit play the WebM it makes,
`e2e/audio-squeeze.spec.js`), and its decoder reads Chrome's own MediaRecorder recordings.

## How it runs under the Content Security Policy

The page's policy is unchanged and has no `'wasm-unsafe-eval'`. The module is compiled in a same-origin worker
(`worker-src 'self'`): Netlify's edge function adds no policy to `.js` files, so the worker may compile it.
`e2e/audio-squeeze.spec.js` runs it under the live site's headers in Chromium and WebKit with no policy report.

## Offline

`sw.js` precaches `opus.wasm` and the worker's files, so a file chosen offline is still squeezed.

## Refreshing

1. `npm view @evan/opus time --json`; pick a version at least two weeks old.
2. `npm pack @evan/opus@<version>` in an empty scratch folder; check `npm view @evan/opus@<version> dist.integrity`.
3. Copy `wasm/opus.wasm` and `LICENSE`; write the version and SHA-256s above.
4. Run `npx vitest run tests/audio-squeeze-*.test.js` and `npx playwright test e2e/audio-squeeze*.spec.js`, in
   WebKit too (`FV_WEBKIT=1 … --project=webkit-student`).
