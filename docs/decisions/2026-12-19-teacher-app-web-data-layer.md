# The Teacher App Runs the Web's Data Layer on the Phone (2026-12-19)

Supersedes points 2 and 4 of `2026-12-19-teacher-app-grade-math.md`.

1. The Swift teacher app runs the phone page's own data layer in Apple's JavaScript engine (JavaScriptCore): the reads, the saves, the offline queue, Demo Mode and the grade math, all as `teacher-mobile/` imports them from `shared/`. None of it is written again in Swift.
2. Swift draws the screens and gives the data layer what a browser would: storage (one SQLite file the system never empties, protected while the phone is locked), the network (with the teacher's token), sign-in, timers and the connection. The screens read and save only through the data layer.
3. `scripts/build-teacher-pack.mjs` packs those files into one file at each app build, and the app carries the copy it was built with. `tests/teacher-pack.test.js` (Node) and `EngineTests` (the phone) check it against `tests/fixtures/golden-grades.json`, a save kept offline through a restart and sent once, and a Demo save kept with nothing sent.

Why: two copies of the queue, the class loading and Demo Mode would drift as two copies of the grade math would, and every rule the web already keeps (the newer mark wins, a local id re-keyed, one request id on every try, failures only on the sync dot) comes with it.

Colin chose "Web's, on the phone" over a queue written in Swift.
