# Type-Check the Rest

Every file type-checked, then the biggest files cut where the cut is clean. Plan: `docs/plans/typecheck-rest-plan.md` (its "Picking this up in a new session" says how to start). Colin, Nov 29 2026: "For everything we do from now on, there must be type checking."

- **Where it stands (Dec 3 2026, morning):** run 1 merged 16 pull requests overnight (#2262, #2265–#2276, #2277, #2278, #2281). 6,540 errors are down to 2,905 and 106 unchecked files to 42. The pilot, Phone and Assignments and rubrics lists are empty; the small files list holds three files (`s/page-view.js`, `teacher/grading-setup-copy.js`, `teacher/page-dashboard.js`).
- **Lanes after step 1:** small files 46 files (340 errors), the pilot 2 (218), Dashboard and Class Settings 1 (43), Gradebook 5 (421), Phone 7 (785), Student pages and observations 6 (429), Data layer and sign-in 6 (460), App frame 1 (241), Student page 8 (859), Assignments and rubrics 6 (396), Reports and comments 9 (914). Fewer area files than the plan's table: six more files reached no errors than it expected, and `teacher/router.js`, `teacher/page-dashboard.js` and the rest of Dashboard now have 20 or fewer, so they are on the small files' list.
- **Names step 1 did not declare** (each needs its code looked at, or has no file that owns it): `CommentPersonal`, `activeCourse`, `focusStudentId`, `_focusGap`, `filterPopoverItems` and `__V2_GRADEBOOK_READY` are read but set by no file; `__MOBILE` is set only in `teacher-mobile/index.html`; `BarcodeDetector` is the browser's; `Sentry` already has a typed declaration a checked file uses.
- **Next:** Gradebook's fixes and gather. Then Student pages and observations, and Dashboard and Class Settings.
- **Waiting for Colin:**
  - How to type state that starts null and is set at page start. It holds the Student page types (fixes #2272 and gather #2275 merged), and Gradebook's and Dashboard's types after them.
  - Draft #2279 (the teacher's own sentences never reached the sentence bank).
  - Draft #2280 (Cancel on "+ Sentence" threw an error).
  - Reports and comments types wait on him seeing those two (its fixes, #2278, merged).
- **Left out:** the Data layer and App frame areas, until `claude/missing-counts-as` lands.
- **Not built:** the close (step 5), Phase 2.
