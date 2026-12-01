# Recordings, Work Together, writing marks and kept files are on by default (2026-12-01)

Colin, Dec 1 2026: "i'm the only one who would use it, so flip those switches on." The four build flags `recordings`, `workTogether`, `writingMarks` and `keepFile` (`shared/build-flags.js`) default to true. After the next release every teacher and student sees the features.

- **The flags and their off branches stay.** Nothing is removed in the pull request that flips them.
- **A device can still turn one off.** `?fv-build-off=recordings` (several names with commas) stores `'0'` for that flag on that browser, and `BuildFlags.on` reads `'0'` as off for these four only. This is the escape hatch if a feature misbehaves in a classroom. `?fv-build=recordings` stores `'1'`, which clears an earlier off. For every other flag that defaults to true, the device is still ignored.
- **Tests turn a flag off with `'0'`**, not by removing the key (removing it now means the default, which is on).
