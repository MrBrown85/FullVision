# Recordings on the Student Page: Editing, Files, Links and Wide Screens

Slice A3 of `docs/plans/audio-submissions-plan.md`, behind the `recordings` build flag (on by default since Dec 1 2026, not yet released), after A2's record-and-send flow. Built, not on `main` until its pull request merges, not released.

- **Edit a Part** (artboard 31), from a part's sheet, only for the person who recorded it: tall waveform with the trimmed ends grey, playhead and time, "Keeps 0:08 – 3:28", Play, Start Here, End Here, Cut Selection, Undo, Split behind ⋯. Ends drag or move with arrow keys; a drag across the bars selects; every drag has a button way. Edits are kept ranges only (`RecordingModel.cut`, `.split`, `RecEditMath`), saved with `RecData.updatePart`; the sound is never re-encoded. Split has no call of its own in the seam, so the second half is the same file added as a second part (`s/rec-edit-split.js`).
- **Silence trimmed for you** (artboard 42): after a take, Listen Back trims the quiet at the start and end that `AudioPeaks` reports, says "Trimmed 0:04 of Silence" with Undo, plays what is left, and saves it as a trim when the part is kept (`s/rec-trim.js`).
- **Choose an Audio File** (artboards 27, 29, 6, 9): mp3, m4a, wav, ogg, webm, aac, flac; a video keeps only its sound; over 100 MB, a non-audio file and a GarageBand project each say what to do. A file the device cannot decode goes up with flat bars (`s/rec-file*.js`).
- **Paste a Link** (artboard 10): https only, with the warning about links that open only for their owner (`s/rec-link*.js`).
- **A computer and an iPad** (artboards 51, 52): from 640 px one wider column with Record Part N, Choose From Files and "Recorded It in Voice Memos?"; from 1024 px two panes with Add a Part, drop a file anywhere, the microphone menu with a level meter, and Space to record (`s/rec-wide*.js`).

Not built: a sent link's own screen when the recording is opened again (A4's cards); squeezing big files (A12).
