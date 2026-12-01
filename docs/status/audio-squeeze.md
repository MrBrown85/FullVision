# One Recording Format, and Big Files Made Smaller on the Device

Slice A12 of `docs/plans/audio-submissions-plan.md` (the board's call 8), behind the `recordings` build flag. Built, on `main` when its pull request merges, not released.

- **Every recording is squeezed to Opus in WebM** on the student's device before it goes up, at 32 kbps mono: a chosen audio file (WAV, AIFF, MP3, M4A, FLAC, Ogg) and the sound of a video, and a take an older iPhone recorded as AAC. A take already in Opus is kept exactly as recorded; nothing stored is squeezed again (`shared/audio-squeeze*.js`, `s/rec-file-squeeze.js`).
- **The 100 MB wall is gone for anything squeezable.** A 269 MB WAV goes up as 5.8 MB. WAV and AIFF are read a slice at a time, so memory stays flat at any size; other files are decoded whole only when the device can hold it.
- **Never blocks the student:** a device that cannot squeeze, a squeeze that fails, is cancelled, would need too much memory or would make the file bigger, all send the original as before (to 100 MB).
- **Plays everywhere:** WebM was chosen because iPhones play Opus in WebM from iOS 17.5 (17.4 with a known bug) and in Ogg only from 18.4. Older devices decode it in a worker with libopus (`vendor/opus/`) and play a WAV.
- **The row** (artboard 9): Making It Smaller with its percent and Cancel, then Uploading; the file's name and the size it started at.

Not proven: a real iPhone or iPad. Not built: streaming decoders for MP3 and M4A (WebCodecs needs a reader for each container), and uploading a recording piece by piece as it is made (the pieces are ready for it).
