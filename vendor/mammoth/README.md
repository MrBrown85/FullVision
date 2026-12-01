# mammoth.js, for turning a Word file into writing

mammoth.js by Michael Williamson, as published on npm, unchanged. `shared/word-writing.js` loads it the first time a student chooses a Word file on Check and Send, never on page load, and calls only `convertToHtml`. The HTML it gives goes through the paste cleaner (`shared/writing-paste.js`) before anything is kept, so only what the writing rule allows comes through. It runs in the student's browser; nothing about the file is sent anywhere. Licence: BSD-2-Clause (`LICENSE`).

## Version

- Package: `mammoth` **1.13.0** (published 2026-09-26)
- Tarball: https://registry.npmjs.org/mammoth/-/mammoth-1.13.0.tgz
- Integrity (npm registry, checked against the download): `sha512-2cawcYFcP7ISfXbBcL9lmVgTNWo88v/52ND1gnywHtVT/pX0//puPnf0iMPV9ZgmuvNOE+zkIhDgZ9M2c2dDDg==`
- SHA-256 of `mammoth.browser.min.js` as copied: `92914a3708cfdf1e62cb553d1856a7fedab21da83d8ee82845de2f897b368cab`

## What was copied

| Here                     | From the package         | Why                                                         |
| ------------------------ | ------------------------ | ----------------------------------------------------------- |
| `mammoth.browser.min.js` | `mammoth.browser.min.js` | The library, as a plain script that sets `window.mammoth`.  |
| `LICENSE`                | `LICENSE`                | Its licence.                                                |

## Safe to run on a student's file

- 1.11.0 turned off reading files outside the document (linked pictures); 1.12.2 stopped a document's styles from turning it back on. FullVision passes no `externalFileAccess`, so a linked picture is left out.
- The bundle's one `new Function` is underscore's `template`, which mammoth's conversion never calls; the student page's content security policy has no `unsafe-eval`, so it could not run anyway.
- Pictures come to FullVision as bytes through `convertImage`; mammoth's own `<img>` markup is dropped by the cleaner.
- The release notes advise a separate thread with a time limit for untrusted documents. Here the file is the student's own, read on their own device, so a slow file slows only that page.

## Why this and not our own reader

Word's format has many ways to say the same thing (styles that inherit, numbering definitions, fields, content controls, moved and tracked text). mammoth has handled them for ten years with tests from real files; fflate (`vendor/fflate/`) is still used for the first look at the file's parts, to tell a Word document from a Pages file, an older .doc or one with macros before mammoth loads.
