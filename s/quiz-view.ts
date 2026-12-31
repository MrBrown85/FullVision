// @ts-check
/* A quiz on the student's page, drawn (docs/plans/quizzes-plan.md, slice Q3b;
   the board's "Taking It on a Phone"). State in, HTML out: s/quiz.js draws
   it on the student's page and shared/preview-student.ts draws it inside
   Preview as Student's device, so the two cannot differ.

   One scrolling page, numbered in the student's own order, with a count of
   what is left, each answer a control from s/question-kinds.js; a quiet line
   says whether the answers are saved; Send asks first (Ready to Submit, or the
   questions not answered, whose primary button is up in the page and never
   where the Send that opened it was); then Sent, and Try Again when the quiz
   allows another. The key is not here: a model has no right answer, so
   nothing drawn shows one, and nothing is graded or said to be right.

   Every text reaches the page through esc (shared/html.js). Names start
   sp-quiz- (s/quiz.css). What is out of sight at rest is `hidden`, and the
   stylesheet makes that win. */
import { StudentQuestionKinds } from './question-kinds.ts';
import { StudentQuizBlanks } from './quiz-blanks.ts';
import { StudentQuizChanged } from './quiz-changed.ts';
import { StudentQuizLevel } from './quiz-level.ts';
import { StudentQuizMatch } from './quiz-match.ts';
import { StudentQuizModel } from './quiz-model.ts';
import { StudentQuizNumber } from './quiz-number.ts';
import { StudentQuizPassage } from './quiz-passage.ts';
import { StudentQuizPicture } from './quiz-picture.ts';
import { esc } from '../shared/html.ts';
import type {
  QzAnswers,
  QzBack,
  QzBlanksBody,
  QzMatchBody,
  QzModel,
  QzQuestion,
  QzReturnedQuestion,
} from './quiz-model.ts';

export type Status = { kind: string; at: number; notSaved?: string[] };
export type Ctx = {
  mode: string;
  course?: string;
  title: string;
  due?: string;
  m?: QzModel | null;
  answers?: QzAnswers;
  status?: Status;
  message?: string;
  busy?: boolean;
  noRetry?: boolean;
  preview?: boolean;
  demo?: boolean;
  back?: QzBack | null;
  top?: string;
  changed?: Record<string, true>;
};

export const StudentQuizView = (function () {
  'use strict';

  const M = StudentQuizModel;
  const BACK =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 5l-7 7 7 7"/></svg>';

  function plural(n: number, one: string, many: string) {
    return n + ' ' + (n === 1 ? one : many);
  }

  function when(iso: string) {
    const t = iso ? new Date(iso) : null;
    return t && !isNaN(t.getTime())
      ? t.toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
      : '';
  }
  /** @param day a YYYY-MM-DD date */
  function dayOf(day: string) {
    const t = day ? new Date(day + 'T12:00:00') : null;
    return t && !isNaN(t.getTime()) ? t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '';
  }
  function clock(ms: number) {
    return new Date(ms).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });
  }

  /**
   * The quiet line under the questions.
   **/
  function savedLine(s: Status | undefined, c: Ctx) {
    if (c.preview) return 'This is a preview. Nothing is saved or sent.';
    const k = s ? s.kind : 'idle';
    if (k === 'offline') return 'Saved on this phone. It will be sent when the phone is online.';
    if (k === 'saving') return 'Saving…';
    if (k === 'refused') return StudentQuizChanged.notSavedLine(s && s.notSaved, c.m);
    if (k === 'saved') {
      return 'Saved' + (s && s.at ? ' · ' + clock(s.at) : '') + (c.demo ? '' : ' · You can finish on another phone');
    }
    return 'Answers save automatically.';
  }

  function headHtml(c: Ctx) {
    return (
      '<header class="sp-quiz-head">' +
      '<button type="button" class="sp-quiz-back" data-act="quiz-back">' +
      BACK +
      '<span>' +
      (c.mode === 'returned' ? 'Back' : 'Assignments') +
      '</span></button>' +
      (c.course || c.due
        ? '<p class="sp-quiz-class">' + esc([c.course, c.due].filter(Boolean).join(' · ')) + '</p>'
        : '') +
      '<h1 class="sp-quiz-title" id="sp-quiz-title" tabindex="-1">' +
      esc(c.title) +
      '</h1></header>'
    );
  }

  /**
   * The state of one card: the line at its top and its tint.
   **/
  function stateOf(q: QzQuestion, answers: QzAnswers) {
    return M.isAnswered(q, answers[q.id]);
  }

  function cardHtml(q: QzQuestion, i: number, total: number, answers: QzAnswers, changed: Record<string, true>) {
    const done = stateOf(q, answers);
    const sub = q.kind === 'choice' && q.multiple ? ' · Pick all that apply' : '';
    return (
      '<section class="sp-quiz-q' +
      (done ? '' : ' sp-quiz-todo') +
      '" data-qbox="' +
      esc(q.id) +
      '" data-pos="' +
      (i + 1) +
      '"><div class="sp-quiz-qn"><span>Question ' +
      (i + 1) +
      ' of ' +
      total +
      esc(sub) +
      '</span>' +
      StudentQuizChanged.head(changed, q, done) +
      '</div>' +
      StudentQuizChanged.body(changed, q, StudentQuestionKinds.quizBody(q, answers[q.id])) +
      '</section>'
    );
  }

  function takeHtml(c: Ctx) {
    const m = c.m!;
    const answers = c.answers || {};
    const n = M.counts(m, answers);
    const one = n.total === 1;
    return (
      headHtml(c) +
      (one
        ? ''
        : '<div class="sp-quiz-progress"><div class="sp-quiz-progress-text"><span class="sp-quiz-count" id="sp-quiz-count" aria-live="off">' +
          countLine(n) +
          '</span><div class="sp-quiz-bar" aria-hidden="true"><i id="sp-quiz-bar-fill" style="width:' +
          barWidth(n) +
          '%"></i></div></div><button type="button" class="sp-quiz-link" id="sp-quiz-next" data-act="quiz-next"' +
          (n.left ? '' : ' hidden') +
          '>Next Unanswered</button></div>') +
      '<div class="sp-quiz-list">' +
      StudentQuizPassage.group(m.questions, (q, i) => cardHtml(q, i, n.total, answers, c.changed!), 'div') +
      '</div>' +
      '<div class="sp-quiz-foot">' +
      '<p class="sp-quiz-saved" id="sp-quiz-saved" aria-live="off">' +
      esc(savedLine(c.status, c)) +
      '</p>' +
      (c.message
        ? '<p class="sp-quiz-msg" id="sp-quiz-msg" role="alert" tabindex="-1">' + esc(c.message) + '</p>'
        : '') +
      '<button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-send-ask"' +
      (c.busy ? ' disabled' : '') +
      '>' +
      (one ? 'Submit Answer' : 'Submit Answers') +
      '</button></div>'
    );
  }

  function countLine(n: { total: number; done: number }) {
    return n.done + ' of ' + n.total + ' answered';
  }
  /** The bar's width, as a share of the questions.*/
  function barWidth(n: { total: number; done: number }) {
    return n.total ? String(Math.floor((100 * n.done) / n.total)) : '0';
  }

  /** What a try may do after Send, in a sentence.*/
  function triesNote(m: QzModel) {
    if (m.tries === 1) return 'This quiz allows one try. After you submit, only your teacher can reopen it.';
    if (m.tries === 0) return 'You can retake this quiz after you submit.';
    const left = m.triesLeft == null ? 0 : m.triesLeft;
    return left > 0
      ? 'This quiz allows ' + m.tries + ' tries. After you submit, you have ' + plural(left, 'try', 'tries') + ' left.'
      : 'This is your last try. After you submit, only your teacher can reopen it.';
  }

  function checkHtml(c: Ctx) {
    const m = c.m!;
    const n = M.counts(m, c.answers || {});
    const left = n.left;
    const primary = left
      ? '<button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-back-to-questions">Return to Quiz</button>' +
        '<button type="button" class="sp-quiz-btn sp-quiz-quiet" data-act="quiz-send"' +
        (c.busy ? ' disabled' : '') +
        '>Submit Anyway</button>'
      : '<button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-send"' +
        (c.busy ? ' disabled' : '') +
        '>' +
        (n.total === 1 ? 'Submit Answer' : 'Submit Answers') +
        '</button><button type="button" class="sp-quiz-btn sp-quiz-quiet" data-act="quiz-back-to-questions">Return to Quiz</button>';
    return (
      headHtml(Object.assign({}, c, { title: left ? 'Submit Answers?' : 'Ready to Submit', due: '' })) +
      '<div class="sp-quiz-body"><section class="sp-quiz-card">' +
      '<p class="sp-quiz-lead">' +
      esc(
        left
          ? plural(left, 'Question', 'Questions') + ' Not Answered'
          : n.total === 1
            ? 'The question is answered.'
            : 'Every question is answered.',
      ) +
      '</p><div class="sp-quiz-actions">' +
      primary +
      '</div>' +
      (c.message
        ? '<p class="sp-quiz-msg" id="sp-quiz-msg" role="alert" tabindex="-1">' + esc(c.message) + '</p>'
        : '') +
      (left
        ? '<div class="sp-quiz-todo-list">' +
          n.unanswered
            .map(function (p) {
              return (
                '<button type="button" class="sp-quiz-link" data-act="quiz-jump" data-pos="' +
                p +
                '">Question ' +
                p +
                '</button>'
              );
            })
            .join('') +
          '</div>'
        : '') +
      '<p class="sp-quiz-note">' +
      esc(triesNote(m)) +
      '</p></section></div>'
    );
  }

  /**
   * Your answers, read only: for a try that is sent or closed.
   **/
  function mineHtml(m: QzModel, answers: QzAnswers) {
    if (!m.questions.length) return '';
    return (
      '<section class="sp-quiz-card sp-quiz-mine"><h2 class="sp-quiz-h2">Your Answers</h2><ol class="sp-quiz-answers">' +
      m.questions
        .map(function (q) {
          const said = M.describe(q, answers[q.id]);
          return (
            '<li><span class="sp-quiz-ans-q">' +
            esc(q.prompt) +
            '</span><span class="sp-quiz-ans-a' +
            (said ? '' : ' sp-quiz-none') +
            '">' +
            esc(said || 'Not Answered') +
            '</span></li>'
          );
        })
        .join('') +
      '</ol></section>'
    );
  }

  function sentHtml(c: Ctx) {
    const m = c.m!;
    const n = M.counts(m, c.answers || {});
    const at = when(m.sentAt);
    return (
      headHtml(c) +
      '<div class="sp-quiz-body"><section class="sp-quiz-card"><h2 class="sp-quiz-h2" id="sp-quiz-sent" tabindex="-1">Submitted</h2>' +
      '<p class="sp-quiz-line">' +
      esc(
        (at ? at.replace(/\.$/, '') + '. ' : '') + // "9:44 a.m." has its full stop already
          (n.left
            ? 'You answered ' + n.done + ' of ' + n.total + ' questions.'
            : n.total === 1
              ? 'The question was answered.'
              : 'All ' + n.total + ' questions answered.') +
          ' Your teacher returns it with your result.',
      ) +
      '</p>' +
      (m.closed
        ? '<p class="sp-quiz-line">' +
          esc(dayOf(m.closesOn) ? 'This quiz closed on ' + dayOf(m.closesOn) + '.' : 'This quiz is closed.') +
          '</p>'
        : '') +
      (m.canTryAgain
        ? '<p class="sp-quiz-line">' +
          esc(
            (m.tries === 0 ? 'You can retake this quiz.' : 'This quiz allows ' + m.tries + ' tries.') +
              ' A new try starts with no answers.',
          ) +
          '</p>'
        : '') +
      (c.message
        ? '<p class="sp-quiz-msg" id="sp-quiz-msg" role="alert" tabindex="-1">' + esc(c.message) + '</p>'
        : '') +
      '</section>' +
      mineHtml(m, c.answers || {}) +
      '</div>' +
      (m.canTryAgain
        ? '<div class="sp-quiz-foot"><button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-again"' +
          (c.busy ? ' disabled' : '') +
          '>' +
          (c.busy ? 'Starting…' : m.triesLeft == null ? 'Retake Quiz' : 'Retake Quiz (' + m.triesLeft + ' Left)') +
          '</button></div>'
        : '')
    );
  }

  function closedHtml(c: Ctx) {
    const m = c.m!;
    const n = M.counts(m, c.answers || {});
    const on = dayOf(m.closesOn);
    return (
      headHtml(c) +
      '<div class="sp-quiz-body"><section class="sp-quiz-card"><h2 class="sp-quiz-h2" id="sp-quiz-closed">' +
      esc(on ? 'This Quiz Closed on ' + on : 'This Quiz Is Closed') +
      '</h2><p class="sp-quiz-line">' +
      esc(
        n.done
          ? 'You answered ' +
              n.done +
              ' of ' +
              n.total +
              ' before the quiz closed. Those answers are saved. Ask your teacher to reopen the quiz if you need to finish.'
          : m.tryNumber > 0
            ? 'No questions were answered before the quiz closed. Ask your teacher to reopen it.'
            : 'The quiz was not started before it closed. Ask your teacher to reopen it.',
      ) +
      '</p></section>' +
      (m.tryNumber > 0 ? mineHtml(m, c.answers || {}) : '') +
      '</div>'
    );
  }

  function resumeHtml(c: Ctx) {
    const n = M.counts(c.m!, c.answers || {});
    const go = StudentQuizChanged.resume(c.m!, c.changed, n.next);
    return (
      headHtml(c) +
      '<div class="sp-quiz-body"><section class="sp-quiz-card"><h2 class="sp-quiz-h2" id="sp-quiz-resume">Pick Up Where You Left Off</h2>' +
      '<p class="sp-quiz-line">' +
      esc(
        n.done +
          ' of ' +
          n.total +
          ' answered. Your answers are available on any device where you sign in with your card.',
      ) +
      '</p>' +
      go.chip +
      '</section></div>' +
      '<div class="sp-quiz-foot"><button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-carry-on">Continue at Question ' +
      go.to +
      '</button></div>'
    );
  }

  /* ── When it comes back (quiz-result, slice Q5b; the board's "When It Comes Back") ──
     The result and the teacher's comment are the page's own Your Result
     (s/page-view.js, drawn from calc.js's words), handed in as `top`: nothing here
     works out or formats a grade. Under it, with Look Again, the student's own
     numbering, each question marked with a word and a mark (never colour alone),
     the teacher's comment on an answer, the right answer, any other answer that
     counts and the "why" line only where the quiz shows them. "Grade
     Only" stops after the comment. */
  const MARKS: Record<string, { word: string; mark: string; cls: string }> = {
    right: { word: 'Right', mark: '✓', cls: 'y' },
    partly: { word: 'Partly Right', mark: '½', cls: 'p' },
    wrong: { word: 'Not Right', mark: '✗', cls: 'n' },
    waiting: { word: 'Not Assessed Yet', mark: '…', cls: 't' },
    out: { word: 'Not Counted', mark: '–', cls: 'o' },
  };

  /** The first question that is not right, or 0.*/
  function firstMissed(questions: QzReturnedQuestion[]) {
    for (let i = 0; i < questions.length; i++) {
      const r = questions[i].result;
      if (r === 'wrong' || r === 'partly') return questions[i].number;
    }
    return 0;
  }

  function returnedAnswerHtml(q: QzReturnedQuestion) {
    const k = q.result === 'level' ? StudentQuizLevel.mark(q) : q.result ? MARKS[q.result] : null;
    const said = M.describe(q, q.yours);
    let lines = '';
    const mineWords = q.kind === 'choice' || q.kind === 'true_false' ? 'You chose: ' : 'Your answer: ';
    lines += said
      ? '<p class="sp-quiz-ra-yours">' + esc(mineWords + said) + '</p>'
      : '<p class="sp-quiz-ra-yours">' + esc('This question was not answered.') + '</p>';
    lines += window.StudentQuizFix ? window.StudentQuizFix.item(q) : ''; // Corrections: Fix It, or the fix sent
    if (q.result !== 'right') {
      const right = q.answer === undefined ? '' : M.describe(q, q.answer);
      if (right) lines += '<p class="sp-quiz-ra-key">' + esc('Right Answer: ' + right) + '</p>';
      const also = (q.accepted || [])
        .map(function (a: unknown) {
          return M.describe(q, a);
        })
        .filter(Boolean);
      if (also.length) lines += '<p class="sp-quiz-ra-key">' + esc('Also accepted: ' + also.join('; ')) + '</p>';
      if (q.why) lines += '<p class="sp-quiz-ra-why">' + esc(q.why) + '</p>';
    }
    lines += StudentQuizLevel.line(q);
    if (q.note) {
      lines +=
        '<p class="sp-quiz-ra-note"><span class="sp-quiz-ra-by">From Your Teacher</span> ' + esc(q.note) + '</p>';
    }
    return (
      '<li class="sp-quiz-ra' +
      (k ? ' sp-quiz-ra-is-' + k.cls : '') +
      '" data-pos="' +
      q.number +
      '" tabindex="-1"><span class="sp-quiz-mk' +
      (k ? ' sp-quiz-mk-' + k.cls : ' sp-quiz-mk-none') +
      '" aria-hidden="true">' +
      (k ? k.mark : '') +
      '</span><div class="sp-quiz-ra-body"><p class="sp-quiz-ra-q"><span class="sp-quiz-ra-n">Question ' +
      q.number +
      (k ? ' · ' + esc(k.word) : '') +
      '</span> ' +
      esc(q.prompt) +
      '</p>' +
      StudentQuizPicture.figure(q.picture) +
      lines +
      '</div></li>'
    );
  }

  function returnedHtml(c: Ctx) {
    const b = c.back!;
    const missed = b.shows === 'grade' ? 0 : firstMissed(b.questions);
    return (
      headHtml(c) +
      '<div class="sp-quiz-body sp-quiz-returned">' +
      (c.top ? '<div class="sp-quiz-top">' + c.top + '</div>' : '') +
      (b.total
        ? '<section class="sp-quiz-card sp-quiz-totalcard"><h2 class="sp-quiz-h2" id="sp-quiz-total-h">Your Total</h2><p class="sp-quiz-total">' +
          esc(M.figure(b.total.earned) + ' of ' + M.figure(b.total.possible)) +
          '</p></section>'
        : '') +
      (b.shows === 'grade'
        ? '<p class="sp-quiz-line sp-quiz-gradeonly">Your teacher shows your result and comment for this quiz.</p>'
        : (missed
            ? '<button type="button" class="sp-quiz-link sp-quiz-look" data-act="quiz-look" data-pos="' +
              missed +
              '">Look Again at Question ' +
              missed +
              '</button>'
            : '') +
          (b.questions.length
            ? '<section class="sp-quiz-card sp-quiz-mine"><h2 class="sp-quiz-h2" id="sp-quiz-returned">Your Answers</h2>' +
              (window.StudentQuizLater ? window.StudentQuizLater.held(b) : '') + // the answers wait (Writes Later)
              (window.StudentQuizFix ? window.StudentQuizFix.lead(b) : '') + // Corrections: what to fix, or sent
              '<ol class="sp-quiz-answers sp-quiz-ras">' +
              StudentQuizPassage.group(b.questions, returnedAnswerHtml, 'li') +
              '</ol></section>' +
              (window.StudentQuizFix ? window.StudentQuizFix.foot(b, c) : '')
            : '')) +
      '</div>'
    );
  }

  function plainHtml(c: Ctx, title: string, line: string, again: boolean) {
    return (
      headHtml(Object.assign({}, c, { title: title })) +
      '<div class="sp-quiz-body"><section class="sp-quiz-card"><p class="sp-quiz-line" role="status">' +
      esc(line) +
      '</p>' +
      (again
        ? '<div class="sp-quiz-actions"><button type="button" class="sp-quiz-btn sp-quiz-primary" data-act="quiz-retry"' +
          (c.busy ? ' disabled' : '') +
          '>Try Again</button></div>'
        : '') +
      '</section></div>'
    );
  }

  /** The screen: the quiz's own root, everything inside it.*/
  function html(c: Ctx) {
    let inner;
    if (c.mode === 'returned' && c.back) inner = returnedHtml(c);
    else if (c.mode === 'loading') inner = plainHtml(c, c.title, 'Loading Quiz…', false);
    else if (c.mode === 'failed') {
      inner = plainHtml(
        c,
        c.title,
        c.message || 'FullVision could not be reached. Check the internet connection and try again.',
        !c.noRetry,
      );
    } else if (!c.m) inner = plainHtml(c, c.title, 'This quiz cannot be opened now. Ask your teacher.', false);
    else if (c.mode === 'check') inner = checkHtml(c);
    else if (c.mode === 'resume') inner = resumeHtml(c);
    else if (c.mode === 'sent') inner = sentHtml(c);
    else if (c.mode === 'closed') inner = closedHtml(c);
    else inner = takeHtml(c);
    return (
      '<div class="sp-quiz sp-quiz-' +
      esc(c.mode) +
      '" data-quiz-mode="' +
      esc(c.mode) +
      '">' +
      inner +
      (c.demo ? '<p class="sp-quiz-fine">This is Demo Mode. Nothing is sent anywhere.</p>' : '') +
      '</div>'
    );
  }

  /* ── In place, so a box being typed in is never drawn again ── */

  /**
   * The count, the bar, Next Unanswered, each card's state and the quiet line, brought up to date.
   **/
  function refresh(root: ParentNode, c: Ctx) {
    if (!root || !c.m) return;
    const answers = c.answers || {};
    const n = M.counts(c.m!, answers);
    const count = root.querySelector('#sp-quiz-count');
    if (count) count.textContent = countLine(n);
    const bar = root.querySelector('#sp-quiz-bar-fill') as HTMLElement | null;
    if (bar) bar.style.width = barWidth(n) + '%';
    const next = root.querySelector('#sp-quiz-next') as HTMLElement | null;
    if (next) next.hidden = !n.left;
    c.m.questions.forEach(function (q) {
      const card = root.querySelector('[data-qbox="' + String(q.id).replace(/["\\]/g, '') + '"]');
      if (!card) return;
      const done = stateOf(q, answers);
      card.classList.toggle('sp-quiz-todo', !done);
      const st = card.querySelector('.sp-quiz-st');
      if (st) st.textContent = done ? 'Answered' : 'Not Answered';
    });
    const saved = root.querySelector('#sp-quiz-saved');
    if (saved) saved.textContent = savedLine(c.status, c);
  }

  /**
   * Choice buttons on one question set to an answer.
   **/
  function setChoices(root: ParentNode, q: QzQuestion, v: unknown) {
    const card = root.querySelector('[data-qbox="' + String(q.id).replace(/["\\]/g, '') + '"]');
    if (!card) return;
    Array.prototype.forEach.call(card.querySelectorAll('[data-act="quiz-pick"]'), function (b: Element) {
      const id = b.getAttribute('data-value') || '';
      const on =
        q.kind === 'true_false' ? (id === 'true' ? v === true : v === false) : Array.isArray(v) && v.indexOf(id) >= 0;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      // One Tab stop for a set of radios, as student.js keeps it: the chosen one, or the first.
      if (!q.multiple) b.setAttribute('tabindex', on ? '0' : '-1');
    });
    if (!q.multiple && !Array.prototype.some.call(card.querySelectorAll('[role="radio"]'), isOn)) {
      const first = card.querySelector('[role="radio"]');
      if (first) first.setAttribute('tabindex', '0');
    }
  }
  function isOn(b: Element) {
    return b.getAttribute('aria-checked') === 'true';
  }

  /**
   * The question a press or a box belongs to.
   **/
  function questionOf(m: QzModel | null | undefined, el: Element | null) {
    const id = el && el.getAttribute ? el.getAttribute('data-q') : '';
    return (
      (m && id
        ? m.questions.filter(function (q) {
            return q.id === id;
          })[0]
        : null) || null
    );
  }

  /**
   * A choice pressed: the question and the answer it makes, or null.
   **/
  function pressed(m: QzModel | null, answers: QzAnswers, el: Element): { q: QzQuestion; value: unknown } | null {
    const q = questionOf(m, el);
    const v = (el.getAttribute('data-value') || '').slice(0, 80);
    if (!q || !v) return null;
    if (q.kind === 'true_false') return v === 'true' || v === 'false' ? { q: q, value: v === 'true' } : null;
    if (q.kind !== 'choice') return null;
    const ok = (q.choices || []).some(c => c.id === v);
    return ok ? { q: q, value: M.choiceNext(q, answers[q.id], v) } : null;
  }

  /**
   * A box typed in: the question, the answer to keep (null clears), and a hint for a number that
   * is not one.*/
  function typed(m: QzModel | null, el: Element): { q: QzQuestion; value: unknown; hint: string } | null {
    const q = questionOf(m, el);
    const raw = (el as HTMLInputElement).value;
    if (!q) return null;
    if (q.kind === 'text' || q.kind === 'short') return { q: q, value: M.textValue(raw), hint: '' };
    if (q.kind === 'blanks')
      return { q: q, value: StudentQuizBlanks.value(q as QzQuestion<QzBlanksBody>, el), hint: '' };
    if (q.kind === 'match') return { q: q, value: StudentQuizMatch.value(q as QzQuestion<QzMatchBody>, el), hint: '' };
    if (q.kind === 'number' && q.body) return StudentQuizNumber.typed(q, el);
    if (q.kind === 'number') {
      const r = M.parseNumber(raw);
      return r.ok ? { q: q, value: r.value, hint: '' } : { q: q, value: null, hint: 'Type a number, like 3.5.' };
    }
    return null;
  }

  return {
    html: html,
    refresh: refresh,
    setChoices: setChoices,
    pressed: pressed,
    typed: typed,
    savedLine: savedLine,
    dayOf: dayOf,
    questionOf: questionOf,
  };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { StudentQuizView });
