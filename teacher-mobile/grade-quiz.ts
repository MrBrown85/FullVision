// @ts-check
/* grade-quiz.js — a quiz on the phone's Grade tab (Quiz Answers Board, G8).

   A quiz counts in To Grade on the phone as on the desktop: GraderWork asks shared/grader-quiz.js, which reads the
   quiz with the model the results screen reads (shared/quiz-model.js), so the Grade tab's
   To Grade and its badge, and the app icon, say what the Dashboard, Assignments and the Gradebook say.

   A quiz is assessed and confirmed in its card on Assignments, which the phone does not have. So, as the phone does
   with a Pages or .doc file it can't mark up (teacher-mobile/grade-kept.js: what it is, a plain line saying where,
   and what it can do), a quiz with answers waiting is listed in To Grade with its count, and tapping it opens its
   sheet: the line saying it is graded in its card on Assignments, on a computer, and Grade Everyone (levels by hand,
   as before). The phone's grader never opens on "the N waiting" of a quiz: grading by hand does not confirm a try, so
   they would never leave To Grade there. The Grade tab lists To Grade where Send Work is on or a quiz waits, as the
   desktop's Inbox does (DashInboxQueue).

   Signed in, the class's quizzes are read as the desktop's Inbox reads them (GraderQuiz.load, which paces itself), and
   the Grade tab is drawn again as they land. Demo Mode has them on the device. Nothing here counts or grades; text
   reaches the HTML only through esc. */
import { noteChoice } from '../data-api/changes.ts';
import { esc } from '../shared/html.ts';

export const MGradeQuiz = (function () {
  'use strict';

  const G = window;
  const LAPTOP = '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>';
  const PENCIL = '<path d="M4 20l4-1 11-11-3-3L5 16z"/>';

  const _icon = (paths: string) =>
    '<span class="m-tg-menu-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
    paths +
    '</svg></span>';

  /**
   * Whether `a` is a quiz this device has read, with the switch on.
   **/
  function isQuiz(cid: string, a: FvAssessment) {
    return !!a && !!G.GraderQuiz && !!G.GraderQuiz.work(cid, a.id);
  }

  /** How many students wait on a quiz piece (GraderWork's count); 0 on any other piece, or before the quiz is read.
   **/
  function waiting(cid: string, a: FvAssessment) {
    return isQuiz(cid, a) ? G.GraderWork.workCounts(cid, a.id).tograde : 0;
  }

  /**
   * Whether anything waits on the piece: sent work (grade-photos.js) or a quiz's answers.
   **/
  function anyWaiting(cid: string, a: FvAssessment) {
    return G.MGradePhotos.toGrade(cid, a).length > 0 || waiting(cid, a) > 0;
  }

  /** Whether the Grade tab lists work to grade: Send Work on, or a quiz with answers waiting.*/
  function lists(cid: string) {
    return G.MGradePhotos.on(cid) || (!!G.GraderQuiz && G.GraderQuiz.waitingInClass(cid));
  }

  /** A quiz with answers waiting: its sheet, and true. Any other piece: false, and the row menu opens as before.
   * html-safe: the title and category through esc; the date and counts are ours.
   **/
  function menu(cid: string, a: FvAssessment) {
    const n = waiting(cid, a);
    if (!n) return false;
    const date = a.date
      ? parseLocalDate(a.date).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
      : 'No Date';
    const meta = (showsCategoryBadge(cid, a) ? [getAssessmentCategoryName(cid, a)] : []).concat(date).join(' · ');
    G.MComponents.presentSheet(
      '<div class="m-tg-menu m-tg-action" role="dialog" aria-label="' +
        esc(a.title) +
        '"><div class="m-tg-action-card"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
        esc(a.title) +
        '</div><div class="m-tg-menu-sub">' +
        esc(meta) +
        '</div></div><p class="m-tg-menu-quiz">' +
        _icon(LAPTOP) +
        '<span>' +
        esc(n + ' to grade. A quiz is graded in its card on Assignments, on a computer.') +
        '</span></p><button type="button" class="m-tg-menu-item" data-action="m-grade-assess" data-aid="' +
        esc(a.id) +
        '">' +
        _icon(PENCIL) +
        '<span class="m-tg-menu-text"><span class="m-tg-menu-title">Grade Everyone</span><span class="m-tg-menu-sub">' +
        esc('All ' + getStudents(cid).length + ', in roster order') +
        '</span></span></button></div><button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button></div>',
      { action: true },
    );
    return true;
  }

  let _timer = 0;
  /** Quizzes read since the Grade tab was drawn: its count and badge again, and the list where it is shown. */
  function _landed() {
    clearTimeout(_timer);
    _timer = setTimeout(function () {
      noteChoice(); // the list keeps what it has read until it hears of a change (redraw.ts)
      if (document.getElementById('m-screen-grade-picker') && G._invalidateAndRerender) G._invalidateAndRerender();
      else if (G.MGradePhotos && G.getActiveCourse) G.MGradePhotos.syncTabBadge(G.getActiveCourse());
    }, 300);
  }

  /** Signed in, read the class's quizzes for the count (GraderQuiz.load paces it; Demo Mode reads nothing).
   **/
  function load(cid: string) {
    if (G.GraderQuiz) G.GraderQuiz.load(cid, _landed);
  }

  return { isQuiz: isQuiz, waiting: waiting, anyWaiting: anyWaiting, lists: lists, menu: menu, load: load };
})();

window.MGradeQuiz = MGradeQuiz; // bridge until the classic files that read it import it
