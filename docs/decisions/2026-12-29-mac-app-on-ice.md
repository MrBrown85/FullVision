# The Mac App Is on Ice and Nothing Checks It (2026-12-29)

Colin, Dec 29 2026: "don't run any mac app tests (swift desktop app) because we're just putting that on ice for a while. so don't run it at night or whenever".

1. **No check builds or tests the Mac app**, on a pull request, after a merge or at night. `iphone-app` stays a required check and covers the two iPhone apps.
2. **Its code, its tests and `ios/test-mac.sh` stay in the repo** for the day it is taken up again. The format and lint check still reads its Swift with the rest of `ios/`.
3. **It will stop building and nobody will notice.** Whoever takes it up starts by making it build, then runs `bash ios/test-mac.sh`. The Swift changed on `claude/print-after-return` (`PrintReportsModel.swift`, `PrintRubrics.swift`) was never compiled.
4. **The tests of `ios/TeacherKit/` still run**, in the teachers' iPhone app's check (`bash ios/test-mac.sh TeacherKit`). It is that app's engine too, and they hold its saves and its sign-in. They build nothing of the Mac app.
