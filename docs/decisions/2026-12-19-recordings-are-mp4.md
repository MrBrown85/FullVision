# Recordings Are MP4 With AAC Sound (2026-12-19)

Supersedes the recorder's Opus-first order and the step that turned a larger device's AAC take into Opus (`docs/plans/audio-submissions-plan.md`, slice A12, "one format on every device").

1. A recording made on the web page is MP4 with AAC sound, mono, at 32 kbps, wherever the browser records it (Chrome and Safari do). Where it does not (Firefox), it is WebM or Ogg with Opus sound, as before.
2. A take goes up exactly as it was recorded. Nothing turns one format into the other.
3. A chosen file that is made smaller (a WAV, a video's sound) is still Opus in WebM, until the iPhone app needs it otherwise.

Why: the students' iPhone app plays MP4 with AAC as it is, and iOS cannot open WebM at all (tried Dec 19 2026). Colin: "I don't really care about format so long as it doesn't take up much space on Supabase." At 32 kbps both take about 14 MB an hour.
