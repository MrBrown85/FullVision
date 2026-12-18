# Audio Submissions, Work Together and Writing Marks

Plan: `docs/plans/audio-submissions-plan.md`. Every slice (A0 to A12, G1 to G3, W1) is built and released, on by default behind the build flags `recordings`, `workTogether`, `writingMarks` and `keepFile` (a device turns one off with `?fv-build-off=<name>`). Migrations `2026120101` to `2026120108` are applied.

Not built:

- Redo Just This Sentence (artboard 43), a cover picture, spoken comments from the teacher.
- Streaming decoders for MP3 and M4A, so a phone never squeezes a compressed file; playing a part over 30 minutes on an older phone.
- The grader's group layout: no Same or Redone marks on a recording sent again; Who Spoke rows do nothing when clicked.
- Your Recording's own "Was due" banner (artboard 24).
- A group's length target (`targetMs`) is not drawn. `lastChange` (who moved or renamed a part) is not set by the seam. Unsure: does the live `rec-part-update` route let any member set `speakers`?
- Needs more SQL: an exact per-part New when a revision comes back, the last device, bars for a first sending's changed parts, a part count on Groups Asking.
- The help article for recordings.

Waits on Colin: Split Here on the server needs migration `2026120203_split_recording_part.sql` applied and `student-submit` deployed (unsure: not recorded as applied).

Not proven: recording has run only against Chromium's fake microphone. Nothing is tried on a real iPhone or iPad (background sending, the locked screen, low-power mode, an older iPhone's AAC pieces, Get Ready's count and the microphone question). The libopus build workflow has not run on GitHub, so `vendor/opus/opus.wasm` is proven reproducible only on a Mac.
