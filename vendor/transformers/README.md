# Transformers.js and ONNX Runtime Web, for transcripts made on the device

Hugging Face's Transformers.js, as published on npm, unchanged, and the ONNX Runtime Web loader it needs. `shared/transcribe-worker.js` imports them the first time a transcript is made, never on page load (slice A10 of the audio plan, in git under `before-lean`). They run Whisper in a worker on the student's phone or the teacher's computer; the sound and the words never leave the device. Licences: Apache-2.0 (`LICENSE`, Transformers.js) and MIT (`LICENSE-onnxruntime`, ONNX Runtime; the npm package ships none, so the MIT text with Microsoft's copyright line is written out here).

## Version

- Package: `@huggingface/transformers` **4.3.2** (published 2026-10-27)
- Tarball: https://registry.npmjs.org/@huggingface/transformers/-/transformers-4.3.2.tgz
- Integrity (npm registry): `sha512-V3+dqf3iWlRYJ9I9GreM3zGQd0lAXnnoPeddmkOQYWAEE4l/+Fi6p7tx/qVUJlKQgLXGim2W76rTOzz+eC0i7g==`
- Package: `onnxruntime-web` **1.31.0-dev.20260914-8d85527a0**, the exact version Transformers.js 4.3.2 bundles
- Tarball: https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.0-dev.20260914-8d85527a0.tgz
- Integrity (npm registry): `sha512-Iy7rtadoBgxS/LLvDr3QW38DB1PNXRnr0GJMcL0TAt7c9qjgVQl83UlGCVyeAnK2InpmW8Uc3PL8XIuqtDeF6g==`
- SHA-256 as copied: `transformers.min.js` `8b5a3171f8876bab2b1820a7d65eb87628e3d30bb5ea85b9dd398e76eb34decb`, `ort-wasm-simd-threaded.js` `c57ca56328877353a575e51bbca6f18450027d6c9bf2307a2cb2c41363b4de9f`, `ort-wasm-simd-threaded.wasm` `06ba057753da3847e4c24f02d91ab133455b0817c69a44993a9a53a2146df9e3`

## What is here, and what is not

| Served at `/vendor/transformers/` | From                                                   | Why                                                                                             |
| --------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `transformers.min.js`             | `@huggingface/transformers` `dist/transformers.min.js` | The library, with ONNX Runtime Web's JavaScript bundled in. An ES module. **Not in git:** see below. |
| `ort-wasm-simd-threaded.js`       | `onnxruntime-web` `dist/ort-wasm-simd-threaded.mjs`    | The loader for the WebAssembly runtime.                                                         |
| `ort-wasm-simd-threaded.wasm`     | `onnxruntime-web` `dist/ort-wasm-simd-threaded.wasm`   | The runtime itself, 14 MB. **Not in git:** a pinned dependency in `package.json`, copied by `scripts/build.sh`. |

The plain WebAssembly build is used, not the larger `asyncify` one the library asks for by default (27 MB): the library picks the plain one itself on Safari before 26, and the worker only runs on the CPU (`device: 'wasm'`), which needs nothing the plain build lacks.

**Why the library is not in git.** GitHub's push protection reads one stretch of the minified library (a list of model names next to "mistral") as a Mistral API key and refuses the push. It is not a key, but allowing it is a change to a security setting that only Colin should make. So `scripts/fetch-transcribe-model.mjs` downloads the npm tarball above at build time, checks it against the registry's integrity, and checks the extracted file's SHA-256 against `scripts/transcribe-model.json` before copying it into `dist/vendor/transformers/`. If that fails, the build goes on without transcripts, as for the model. Colin can instead allow the string once on GitHub and commit the file here like pdf.js.

**Renamed, not edited:** the loader's `.mjs` is saved as `.js`, as for pdf.js (every server sends `.js` as JavaScript). The contents are byte for byte the package's.

The model (Whisper base, multilingual, 8-bit: about 77 MB) is not here either. `scripts/fetch-transcribe-model.mjs` downloads one pinned revision at build time into `dist/models/transcribe/<version>/` and checks each file's SHA-256 against `scripts/transcribe-model.json`.

## How it runs under the Content Security Policy

Same-origin files only. The worker is a same-origin file (`worker-src 'self'`); it imports the library with `import()` and the library imports the loader the same way. The worker hands the library the runtime's bytes itself (`wasmBinary`), from the device's own copy, and turns the library's own caching off, so the library never makes a blob or fetches anything. Its `fetch` is replaced by one that refuses any other host, so a default pointing at a CDN or at huggingface.co fails rather than reaching out. The page's policy carries no `'wasm-unsafe-eval'`: the worker file is served without a policy of its own and compiles the WebAssembly itself, and a real run of the model under the live policy (Chromium and WebKit, `e2e/grader-transcript-real.spec.js`) needed none. If a browser ever refuses the compile, the fix is that one word in `script-src` (`netlify/edge-functions/inject-env.js`), which allows compiling WebAssembly and nothing else.

## Offline

The worker keeps the model and the runtime in Cache Storage (`fv-transcribe-<version>`), not the service worker's cache: `sw.js` lets `/models/` and the runtime's `.wasm` go past it. The library files are cached by the service worker the first time they are used.

## Refreshing

1. Pick a Transformers.js release at least two weeks old (`npm view @huggingface/transformers time --json`) and note the `onnxruntime-web` version in its `dependencies`.
2. `npm pack` both in an empty scratch folder, check each against `npm view <pkg>@<version> dist.integrity`, and unpack them.
3. Copy the two files in the table above over these, renaming the `.mjs`. Set the `onnxruntime-web` version in `package.json` (exact) and the runtime's size and SHA-256 in `scripts/transcribe-model.json`.
4. A new model is a new `version` in `scripts/transcribe-model.json` (`node scripts/fetch-transcribe-model.mjs --pin` writes the sizes and SHA-256s) and the same name in `shared/transcribe.js` `VERSION`.
5. Run `npm test` and `npx playwright test e2e/transcribe.spec.js`, then build with `FV_TRANSCRIBE_MODEL=1` and make one real transcript (the pull request for slice A10 says how).
