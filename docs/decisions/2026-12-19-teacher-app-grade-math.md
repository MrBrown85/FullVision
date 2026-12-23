# The Teacher App Runs the Web's Grade Math on the Phone (2026-12-19)

Points 2 and 4 superseded by `2026-12-19-teacher-app-web-data-layer.md`.

1. The Swift teacher app works out every grade with the web's own `shared/calc.ts`, run on the phone in Apple's JavaScript engine (JavaScriptCore). Grade math is never written in Swift, and the server is not asked for grades.
2. The web's build makes `calc.ts` and its one import into a single file, `calc-bundle.js`, served at fullvision.ca. The app carries the copy it was built with.
3. From the first version another teacher installs (the plan's Stage 9), when online, the app fetches the current `calc-bundle.js`, runs `tests/fixtures/golden-grades.json` through it on the phone, and switches to it only if every grade matches; otherwise it keeps the copy it has. A grade-math change reaches the phone the day it ships, with no app update.
4. `calc.ts`'s one save (`window.v2.saveSectionOverride`) moves to the data layer first, so the file only works out grades.

Why: a teacher grades offline and expects the summary to change at once, so the phone has to do the math; the web already does it in the browser with the same file, so the two always agree. Two copies of 5,865 lines of grade math would drift, and a drifted grade is the worst bug FullVision can have. App Review allows code run in JavaScriptCore that doesn't change what the app does (guideline 2.5.2).

Colin: "what is best practice?", then "yes" to this.
