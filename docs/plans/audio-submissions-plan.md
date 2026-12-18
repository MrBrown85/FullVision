# Audio Submissions, Groups of Any Size, Work Together, and Writing Marks

Build plan for the Audio Submissions Board (Colin, Nov 30 – Dec 1 2026). Students record or upload a recording in named parts, alone or as a group; the teacher plays it in the grader and pins comments to a moment; students form their own groups with a code; Write It Here gains highlight, superscript, subscript and Symbols.

**Built and released:** every slice, A0 to A12, G1 to G3 and W1, on by default behind the build flags `recordings`, `workTogether`, `writingMarks` and `keepFile` (Colin, Dec 1: "flip those switches on"; a device turns one off with `?fv-build-off=<name>`). Migrations `2026120101` to `2026120108` are applied. The contracts are the code: `tests/helpers/rec-contract.js` (the recording seam), `tests/helpers/take-contract.js` (the safety copy, `s/take-sync.ts`), and the teams seam in `s/team-data.ts`. Unsent pieces on a device are kept 24 hours (`docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md`). Status: `docs/status/audio-submissions.md`.

Board: https://claude.ai/artifact/WjKmyqrpsx794VAiHLJsHS (74 artboards). The latest artboard for a screen is the one to build; artboard 15 (tokens and components) and the redlines 16 and 17 win over earlier ones.

## Colin's rulings that still bind

- Never the word "podcast" on a screen. No Chromebook layouts. Audio only: a video keeps only its sound.
- Parts are edited as start and end times; the sound is never re-encoded.
- Anyone in a group can move, rename or Unsend; only the person who recorded a part edits or deletes it. Unsend stops when grading starts.
- No phone notifications. No limit on group size; eight person colours, none a level colour; on a student's own phone they are always blue.
- Transcripts are made on the device only. Audio and text never go to an outside service.
- Every button and menu item has a line icon before its words.

## Still to build

- **Redo Just This Sentence** (artboard 43).
- **A cover picture** on Your Recording (artboard 41).
- **Spoken comments from the teacher** (not in the first build; Colin's call when).
- **Streaming decoders for MP3 and M4A**, so a phone never needs to decode a compressed file whole; playing a part over 30 minutes on an older phone or tablet.
- **The grader's group layout** (artboard 57): Same and Redone marks on a recording sent again; Who Spoke rows that do something when clicked.
- **Your Recording's "Was due" banner** (artboard 24).
- **A group's length target** (`targetMs`) on artboard 55's layout. `lastChange` (who moved, renamed or unsent a part) set by the live half.
- **More SQL:** an exact per-part New when a revision comes back, the last device, bars for a first sending's changed parts, a part count on Groups Asking.
- **Copying shared work to every member** when a teacher says No to a student-made group (today each student keeps only what they added). Unsure: built since?
- **The help article** (`help/articles/recordings.md`, slice A11), now that teachers see the feature.
- **Split Here on the server:** migration `2026120203_split_recording_part.sql` and the `rec-part-split` route are written; unsure whether applied and deployed.

## Risks

- **Real devices.** Recording has run only against Chromium's fake microphone. A real iPhone and iPad are the only proof: background sending, the locked screen, low-power mode, an older iPhone's AAC pieces joining into a playable file, Get Ready's count and the microphone question. Test audio in CI is WebM, Ogg or WAV (GitHub's Chromium cannot play AAC or MP3).
- **libopus.** `vendor/opus/opus.wasm` is pinned by hash (`tests/opus-wasm-pin.test.js`) and proven reproducible only on a Mac; the GitHub workflow "Build libopus WebAssembly" has not been run.
- **Listen Back** still decodes a whole take for its bars, which is heavy on a phone.
