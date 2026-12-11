# The Grader's Pages Open With Their Thumbnail

How the desktop grader loads the pages of student work beside the scoring, after Colin found a piece opening as a grey sheet on Dec 10, 2026. In a pull request, not merged. No grade and no data change; Demo Mode shows its sample files as before.

- **What was slow**: the grader asked for the whole page and showed a grey sheet until it came, on every open and on every step to another student, though the page's thumbnail was usually in memory already. Measured on a stand-in server answering in 400 ms: about 0.9 seconds of grey each time, and one request for open, one for the next student and one more to step back.
- **The thumbnail stands in** (`teacher/grader-pages.js`): the page's thumbnail is on the sheet as it is drawn when a Work tab or Work Wall tile showed it, and otherwise as soon as it comes (it is asked for with the page and is about a tenth of its size). The whole page takes its place when it is in.
- **The next student's page is fetched ahead**: once the pages on screen are in (or after 2.5 seconds), the pages of the students one step before and after are fetched, so a step shows their work at once and a step back asks for nothing. Open, next and back make two page requests where they made three, and neither step waits.
- **What is held, and for how long**: in the page's memory only, never on disk. While the dialog is open it holds the whole pages of the student shown and of the two beside them; before, only the student shown. Closing the dialog lets every whole page go. The thumbnails follow the rules in [work-pictures-kept.md](work-pictures-kept.md).

Not changed: Preview as Student (it waits for every page before it draws), the phone's Mark Up, reader and look (their own pull request), and the glance on the Work Wall, which already keeps its own pictures.

Tests: `tests/grader-pages.test.js` (the stand-in, the neighbours, what is let go), `e2e/grader-page-requests.spec.js` (requests counted on an open, a step and a step back).
