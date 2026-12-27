# The New Data Layer

What the screens will read and save through, on the new database (`database/`). The design's decision is `docs/decisions/2026-12-26-a-new-data-layer-and-database.md`. Nothing in the app uses it yet.

- `change.ts`: what a change is, and what the server is sent and answers.
- `view.ts`: the server's copy with the waiting changes laid over it.
- `changes.ts`: the one list of waiting changes and the one sender. Every part of the app saves through it.
- `store.ts`: where a device keeps both. `browser-store.ts` is the browser's, `memory-store.ts` the tests'.
- `for-math.ts`: marks as the grade math reads them, all of them or only what has been returned.
- `marks.ts`: marks, as a screen reads and gives them.

A change comes off the list only when the server has answered for it. No answer, a fault or being signed out all mean: send it again.
