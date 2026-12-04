# Recording Starts From Get Ready, Pause Is the Main Button, and a Transcript Keeps Going (2026-12-04)

Colin, from the Dec 4 2026 board "Student Assignments: Hand In, Handed In and Motion" (artboard Record), approved "yeah" to building it as drawn. His words:

- "add a layer before the audio recorder begins, too, because it's too sudden!"
- "replace the stop button with pause, and put the stop button at the top in red, so that it's obvious to stop. this might be too easy to accidently stop instead of pause for students"
- On whether a transcript should keep going while the student goes to other screens: "Yes, keep going"

## What was decided

1. **Record Here opens Get Ready, not the recorder.** Cancel at the top left, "Part N" and the piece's title in the middle. The microphone opens here, so the permission question and the blocked-microphone screen come before anything records. A microphone in a white circle with rings that move with the live input level; "We Can Hear You" with a green tick once sound is heard; "We Can’t Hear You" in the existing quiet words when the recorder's own quiet detection (about 8 seconds) hears nothing. The big round red button with a white dot, "Start Recording", is under it.
2. **The count.** Start Recording counts 3, 2, 1 inside the button, one second each, with "Get Ready…" above. Only then does recording start. The recorder is armed on the open stream (`armed: true`, `handle.go()` in `shared/audio-rec-session.js`) and its MediaRecorder starts after the count, so nothing before it is in the take. Record It Again, Start This Part Over and Keep and Record Another go through Get Ready too. A take left on the device from an earlier visit is still shown first (`RecFlow.check`).
3. **Pause is the main button, Stop is at the top.** While recording, the big middle button is Pause (white circle, dark bars, "Pause" under it). Paused, it becomes "Keep Recording" (white circle, red dot), the waveform turns grey and the timer holds. Stop is a solid red button with a white square and the word "Stop" at the top right of the header, away from Pause. The bottom Pause bar and the big round Stop are gone. The script screen (Show My Script) gets the same: Stop top right, Pause as the main control. Cancel still asks "Throw Away This Recording?" once there is more than a few seconds.
4. **A transcript keeps going when the student leaves its screen.** Check With a Transcript runs on the device (`shared/transcribe.js`). The making screen has a Back arrow and Cancel; leaving it (Back, another screen of the recording flow, the Assignments tab) does not cancel the run. Your Recording shows a status chip "Writing Out Your Transcript…" with its progress, then "Transcript Ready" (tap to open) when it finishes. Nothing pulls the student back to the transcript screen by itself. The run and its result are kept by piece for this visit, so leaving the recording flow and coming back finds it. Cancel still stops it. A different student or a sign-out stops it and keeps nothing.
5. **Leaving the app.** Another app or a locked phone pauses the run on iPhone (the page's worker is suspended). The run carries on when the page comes back, if the browser kept it. Only a real iPhone proves this; it is not proven.

## What it does not change

The motion of the screen sliding in is the motion lane's. Where recordings go, the safety copy, the Maximum Length warning and the sending are as they were. A transcript is still never stored and never sent unless the student turns on Send With My Recording.
