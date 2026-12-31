# Vendored libraries

Third-party code the app serves as-is from `vendor/`. Each folder with a README records its exact version, source, hash and licence there. Where a row says "see the library's README", that file has the steps.

| Here                    | Library                       | Version                                | Where it came from                                                           | How to update                                                                                                   |
| ----------------------- | ----------------------------- | -------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `exceljs.min.js`        | ExcelJS                       | version not recorded (header: 19-10-2023) | Copied in `5d3759d8a` (Download All My Data). Source URL not recorded.       | Replace the file, then check Download All My Data opens in Excel. No steps recorded.                            |
| `fflate/`               | fflate                        | 0.8.2                                  | npm package `fflate`                                                         | See `vendor/fflate/README.md`.                                                                                  |
| `jsqr/`                 | jsQR                          | 1.4.0                                  | npm package `jsqr`, `dist/jsQR.js`                                           | See `vendor/jsqr/README.md`.                                                                                    |
| `mammoth/`              | mammoth.js                    | 1.13.0                                 | npm package `mammoth`, `mammoth.browser.min.js`                              | See `vendor/mammoth/README.md`.                                                                                 |
| `opus/`                 | libopus (WebAssembly build)   | libopus 1.5.2                          | Built here from Xiph's source by `scripts/build-opus-wasm.sh`                | See `vendor/opus/README.md`.                                                                                    |
| `pdfjs/`                | pdf.js                        | pdfjs-dist 6.4.299                     | npm package `pdfjs-dist`, legacy build                                       | See `vendor/pdfjs/README.md`.                                                                                   |
| `qrcode.js`             | QR Code Generator for JavaScript (Kazuhiko Arase) | version not recorded   | Copied in `101c9c24e` (QR slips). Source URL not recorded.                   | Replace the file, then check the QR slip and student card sheets still print. No steps recorded.                 |
| `sentry/`               | Sentry browser SDK            | @sentry/browser 10.78.0                | Sentry's CDN build, `browser.sentry-cdn.com/10.78.0/bundle.min.js`           | See `vendor/sentry/README.md`.                                                                                  |
| `supabase.min.js`       | Supabase JavaScript client    | @supabase/supabase-js 2.99.3           | jsDelivr minification of the npm package's `dist/umd/supabase.js` (header)   | Build a new minified copy from the npm package at the new version, update the header, then test sign-in with `npm run dev:local`. |
| `transformers/`         | Transformers.js and ONNX Runtime Web | @huggingface/transformers 4.3.2, onnxruntime-web 1.31.0-dev.20260914-8d85527a0 | npm packages; `scripts/build.sh` and `scripts/fetch-transcribe-model.mjs` | See `vendor/transformers/README.md`.                                                                            |

## Fonts

Inter 4.1 by Rasmus Andersson and the Inter Project Authors, under the SIL Open Font License 1.1 (`assets/fonts/OFL.txt`). `shared/fonts.css` loads them; DECISIONS, "Self-hosted fonts", says why.

Source: `Inter-4.1.zip` from https://github.com/rsms/inter/releases/tag/v4.1 (SHA-256 `9883fdd4a49d4fb66bd8177ba6625ef9a64aa45899767dde3d36aa425756b11e`). The two files in `assets/fonts/` are its `InterVariable.ttf` and `InterVariable-Italic.ttf`, cut down with fontTools 4 to the characters the app and students' names use:

```bash
pyftsubset InterVariable.ttf --flavor=woff2 --layout-features+=tnum,case,zero \
  --unicodes="U+0000-017F,U+0192,U+01A0-01A1,U+01AF-01B0,U+0218-021B,U+0237,U+02B9-02DD,U+0300-036F,U+1E00-1EFF,U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+221A,U+2248,U+2260,U+2264-2265,U+2318,U+2325,U+2713,U+2715,U+2717,U+25A0-25FF,U+2605,U+FEFF,U+FFFD" \
  --output-file=InterVariable-4.1.woff2
```

That is Basic Latin, Latin-1 and Latin Extended-A (French, Spanish, Polish, Turkish and most European names), Vietnamese and the combining accents (BC First Nations orthographies such as SENĆOŦEN and Halq'eméylem), general punctuation (‘ ’ “ ” – — … · ‹ ›), arrows, the minus sign, ✓ ✕ ✗ and the shapes Inter has. The italic file is cut the same way.

The version is in each file's name, so a new Inter is a new name: update `shared/fonts.css`, the preload links in `login.html`, `teacher-mobile/index.html` and `s/index.html`, and `sw.js`'s list.
