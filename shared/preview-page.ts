// @ts-check
/* preview-page.ts: Preview as Student for the new FullVision (data-api/preview.ts), fetched the first time it is opened. It
   is the preview the desktop app has (teacher/preview-student.ts), which draws the student's page with the student's own
   code (s/), so the two can't differ. The files are in teacher/entry.js's order, and the styles in teacher/app.html's. */
import './student-view.ts';
import './website-ask.ts';
import './handout-viewer.ts';
import '../s/rubric-whole.ts';
import '../s/work-marks.ts';
import '../s/page-work.ts';
import '../s/fb-rubric-grid.ts';
import '../s/fb-rubric.ts';
import '../s/page-reflections.ts';
import '../s/page-view.ts';
import '../s/page-carousel.ts';
import '../s/bulletins-tabs.ts';
import '../s/bulletins-view.ts';
import '../s/question-kinds.ts';
import '../s/quiz-blanks.ts';
import '../s/quiz-match.ts';
import '../s/quiz-order.ts';
import '../s/quiz-number.ts';
import '../s/quiz-picture.ts';
import '../s/quiz-passage.ts';
import '../s/quiz-level.ts';
import '../s/quiz-model.ts';
import '../s/quiz-changed.ts';
import '../s/quiz-view.ts';
import '../s/quiz-later.ts';
import '../s/quiz-fix.ts';
import '../s/quiz-fix-demo.ts';
import '../teacher/preview-send.ts';
import '../s/send-note.ts';
import '../s/send-writing.ts';
import '../s/send-word-from.ts';
import '../s/send-word-view.ts';
import '../s/send-word-keep.ts';
import '../s/send-word.ts';
import '../s/send-ways.ts';
import '../s/send-ways-held.ts';
import '../s/send.ts';
import '../teacher/preview-student.css';
import '../s/page-view.css';
import '../s/fb-rubric.css';
import './handout-viewer.css';
import './handout-out.css';
import '../s/bulletins.css';
import '../s/quiz.css';
import '../s/send.css';
import '../s/button-icons.css';
import './preview-page.css';

export { PreviewStudent } from '../teacher/preview-student.ts';
