# The Students' iPhone App

In `ios/`. Runs in the simulator: in Demo Mode, and signed in against `student-submit`'s own code on this Mac (`ios/local-server.mjs`). It has never called the live server or run on a real iPhone.

**Works:** signing in with a card (scan or type, Is This You?, Give This Card Back), staying signed in, Add Another Card, Sign Out, and Try Demo Mode; the page read again when the student looks back; Assignments (To Do, Coming Up, the bands, handout previews), My Learning (the grade, What Makes Up Your Grade with each category's work, Your Work), Your Feedback (the result, comment and rubric), Settings with Switch Class.

**Left, in order:**

- `student-submit` deployed with `shape: 2` and the routes in the address, which waits on Colin. Until then a real card says it couldn't reach FullVision.
- The scanner on a real iPhone: the simulator has no camera, so only its "didn't open" path has run.
- The phone's own Camera opening the app from a printed card. It needs the Apple Developer account and a file on fullvision.ca; until then that scan opens the web page.
- The page last seen, shown offline. It would keep a student's results on the device, so it needs a decision.
- Real handouts: a PDF from the server. Today a real class shows a handout's name, and only Demo Mode shows its pages.
- Work handed in, revisions, groups and See Your Work, which come from other routes than `page`. Today no card says Handed In or Revise by.
- The rubric before work is back (See the Rubric).
- Quizzes (Start the Quiz), Bulletins and Reflect. Their tabs say Not Built Yet, which no release may keep.
- An Apple Developer account, and a run on a real older iPhone.
