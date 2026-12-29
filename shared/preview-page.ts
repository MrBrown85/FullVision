// @ts-check
/* preview-page.ts: Preview as Student for the new FullVision (data-api/preview.ts), fetched the first time it is opened. It
   is the preview the desktop app has (teacher/preview-student.ts), which draws the student's page with the student's own
   code (s/), so the two can't differ. The files are in teacher/entry.js's order, and the styles in teacher/app.html's. */
import './motion-safety.js'; // the picture arrows ask it
import './student-view.ts';
import './website-ask.ts';
import './handout-viewer.ts';
import './handout-pdf.ts';
import './handout-out.ts';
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
import './writing-html.ts'; // a Word file, shown before it is sent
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

import { PreviewStudent } from '../teacher/preview-student.ts';
import { PreviewToday } from '../teacher/preview-today.ts';
import { previewSource } from './preview-source.ts';
import { StudentPageView } from '../s/page-view.ts';
import { StudentView } from './student-view.ts';

export { PreviewStudent, StudentView };

/** Where the student's page would show a piece of work, by the page's own presses (teacher/view-as-student.ts): its card
 * while it is to do, their feedback once it is returned. Work the student has none of leaves the page as it opens. */
function startOn(cid: string, sid: string, aid: string): SvUi {
  const start: SvUi = { tab: 'assignments' };
  const built = (previewSource() || PreviewToday).built(cid, sid, { learning: false });
  if (!built.ready) return start;
  const piece = document.createElement('button');
  piece.setAttribute('data-piece', aid);
  const press = (what: string) => StudentPageView.press(start, built.view, what, piece);
  return (press('pick') || press('feedback') || { ui: start }).ui;
}

/** Opens it at a piece of work, or with none at the Bulletins tab. */
export const openPreviewAt = (cid: string, sid: string, opener: Element, aid: string | null): boolean =>
  PreviewStudent.open(cid, sid, opener, undefined, { ui: aid ? startOn(cid, sid, aid) : { tab: 'bulletins' } });
