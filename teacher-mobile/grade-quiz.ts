// @ts-check
/* grade-quiz.ts — a quiz on the phone's Grade tab (Quiz Answers Board, G8).

   A quiz counts in To Grade on the phone as on the desktop (data-api/waiting.ts), so the Grade tab's To Grade and its
   badge, and the app icon, say what the Dashboard, Assignments and the Gradebook say.

   A quiz is assessed and confirmed in its card on Assignments, which the phone does not have. So, as the phone does
   with a Pages or .doc file it can't mark up (grade-kept.ts: what it is, a plain line saying where, and what it can do),
   a quiz with answers waiting is listed in To Grade with its count, and tapping it opens its sheet: the line saying it
   is graded in its card on Assignments, on a computer, and Grade Everyone (levels by hand, as before). The phone's
   grader never opens on "the N waiting" of a quiz: grading by hand does not confirm a try, so they would never leave To
   Grade there. The Grade tab lists To Grade where Send Work is on or a quiz waits, as the desktop's Inbox does.

   Quizzes don't come with a signed-in class: they are asked for when the count is drawn (data-api/quizLoads.ts keeps the
   pace), and the Grade tab is drawn again as they land. Nothing here counts or grades. */
import { type Assessment, readAssessments } from '../data-api/assessments.ts';
import { onChange, tellElsewhere } from '../data-api/changes.ts';
import { toAssessmentId, toClassId } from '../data-api/ids.ts';
import { loadEveryQuiz } from '../data-api/quizLoads.ts';
import { readStudents } from '../data-api/students.ts';
import { readQuizToGrade } from '../data-api/waiting.ts';
import type { SafeHtml } from '../shared/html.ts';
import { html } from '../shared/html.ts';
import { _categoryName, _dayText, _listsWork } from './grade-list-filters.ts';

const LAPTOP = html`<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>`;
const PENCIL = html`<path d="M4 20l4-1 11-11-3-3L5 16z"/>`;

const _icon = (paths: SafeHtml) =>
  html`<span class="m-tg-menu-icon" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg></span>`;

/** How many students wait on a quiz; 0 on any other piece, or before the quiz is read. */
const waiting = (cid: string, a: { id: string }) => readQuizToGrade(toClassId(cid), toAssessmentId(a.id));

/** Whether the Grade tab lists work to grade: Send Work on, or a quiz with answers waiting. */
const lists = (cid: string) => _listsWork(toClassId(cid));

/** A quiz with answers waiting: its sheet, and true. Any other piece: false, and the row menu opens as before. */
function menu(cid: string, a: Assessment) {
  const n = waiting(cid, a);
  if (!n) return false;
  const classId = toClassId(cid);
  const meta = [_categoryName(classId, a), _dayText(a.assigned)].filter(Boolean).join(' · ');
  const everyone = readStudents(classId, 'lastName').length;
  MComponents.presentSheet(
    String(
      html`<div class="m-tg-menu m-tg-action" role="dialog" aria-label="${a.title}"><div class="m-tg-action-card"><div class="m-tg-menu-head"><div class="m-tg-menu-name">${a.title}</div><div class="m-tg-menu-sub">${meta}</div></div><p class="m-tg-menu-quiz">${_icon(LAPTOP)}<span>${n} to grade. A quiz is graded in its card on Assignments, on a computer.</span></p><button type="button" class="m-tg-menu-item" data-action="m-grade-assess" data-aid="${a.id}">${_icon(PENCIL)}<span class="m-tg-menu-text"><span class="m-tg-menu-title">Grade Everyone</span><span class="m-tg-menu-sub">All ${everyone}, in roster order</span></span></button></div><button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button></div>`,
    ),
    { action: true },
  );
  return true;
}

/* ── Reading them ───────────────────────────────────────────── */

let _timer = 0;
/** More wait than were drawn: the Grade tab's count and badge again, and the list where it is shown. */
function _landed(cid: string) {
  clearTimeout(_timer);
  _timer = window.setTimeout(() => {
    if (document.getElementById('m-screen-grade-picker')) tellElsewhere();
    else if (window.MGradePhotos) MGradePhotos.syncTabBadge(cid);
  }, 300);
}

const _counts = (cid: string) =>
  readAssessments(toClassId(cid))
    .map(a => waiting(cid, a))
    .join();
const _reading = new Set<string>();

/** Reads the class's quizzes for the count. May be asked often. */
function load(cid: string) {
  if (!cid || _reading.has(cid)) return;
  _reading.add(cid);
  let drawn = _counts(cid);
  const look = () => {
    const now = _counts(cid);
    if (now !== drawn) _landed(cid);
    drawn = now;
  };
  const stop = onChange(({ data }) => data && look());
  loadEveryQuiz(toClassId(cid))
    .catch((error: unknown) => console.warn('quizzes to grade not read:', error))
    .finally(() => {
      stop();
      _reading.delete(cid);
      look();
    });
}

export const MGradeQuiz = { waiting, lists, menu, load };

window.MGradeQuiz = MGradeQuiz; // bridge until the classic files that read it import it
