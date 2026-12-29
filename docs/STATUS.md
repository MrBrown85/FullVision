# Where things stand

FullVision is live at fullvision.ca. Since December 29 2026 the computer app is the React app, and it, the phone page and the student page run on a new data layer and new tables ([`ARCHITECTURE.md`](ARCHITECTURE.md)). The old computer app is out of use. The Mac and iPad apps are set aside, with no date.

Built and released: the computer app (scores, rubrics, competencies, the learning map from the BC curriculum, observations, Write Comments and Progress Reports), the teacher's phone page, the student page (assignments, Send Work, typed work, recordings, quizzes, feedback, My Learning and Reflect), Bulletins, the help site and Demo Mode.

**Released** is the `production` branch: each release is a merged pull request into it (`gh pr list --base production --state merged`). Anything merged to `main` after the newest one is not released yet.

**Open work:** one file per feature with work left, in [`status/`](status/README.md), or in [`plans/`](plans/) when its design is still to be built from. A finished feature has no file; its plan and history are in git. Work that is not yet a feature is in [`ROADMAP.md`](ROADMAP.md).
