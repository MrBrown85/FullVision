# The Teacher App: Simulator Until Release, Its Own Sentry Project, Grade Math Alone Fetched (2026-12-19)

Point 1 superseded by `2026-12-20-one-teacher-app-iphone-ipad-mac.md`.

1. The teacher app runs only in the simulator until Stage 9 (Release). No Apple developer team is set and no TestFlight build is made before then; a real-account sign-in, Google sign-in and spoken transcripts are first tried on a real iPhone at Stage 9.
2. Its crash reports go to a Sentry project of its own, made at Stage 9 in the same Sentry account, not the web's project.
3. At Stage 9 the app fetches the current grade math alone (`shared/calc.ts` and its one import) from fullvision.ca, checks it against the golden grades on the phone, and keeps its own copy if any grade differs. The rest of the data layer it carries changes only with an app update.

Why: the golden grades prove exactly the grade math they check, not saving or the queue, and App Review allows downloaded code that doesn't change what the app does.

Colin chose each, one at a time, after the council's readings.
