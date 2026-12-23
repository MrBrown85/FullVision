// @ts-check
/* Corrections on the student's page (Quiz Answers Board, slice H3; the board's PhoneFix; migration 2026120802;
   docs/decisions/2026-12-08-quiz-corrections.md).

   A quiz that comes back with Corrections on (`quiz-result` says corrections { back, sent }) lets the student fix each
   answer marked Not Right that can_fix names: under it, Fix It (the same controls the quiz has: choices, True or
   False, a number, read with its unit and fractions as the quiz reads it, a short answer) and What Went Wrong; at the foot "N of M fixed" and Send Fixes, once. Until the
   fixes are sent the right answers are not on the device (the server holds them back, call 7). Sent, the page asks
   `quiz-result` again and shows each fix, What Went Wrong and, where the quiz shows them, the right answers.

   - from: quiz-result's corrections read onto the returned view (StudentQuizModel.resultFrom calls it).
   - What quiz_result and quiz_fix answer where no server is asked (Demo Mode, Preview as a Student) is
     s/quiz-fix-demo.js's.
   - lead, item, foot: drawn into the returned view by s/quiz-view.js.
   - The presses and typing are this file's own screen file on the student page; s/quiz.js hands over the quiz open
     (StudentPage.quizHost). A fix being written is kept on the returned view in memory only, and goes with it.

   Nothing here knows a right answer before the server sends it, or works out a grade. Text reaches the HTML only
   through esc. */
import { QUIZ_NUMBER_TEXT_MAX, quizNumberReadBack } from '../shared/quiz-number.ts';
import { esc } from '../shared/html.ts';
import type { QzBack, QzFixDraft, QzHost, QzNumberBody, QzOpen, QzQuestion, QzReturnedQuestion } from './quiz-model.ts';

export const StudentQuizFix = (function () {
  'use strict';

  const w = window;
  const KINDS = ['choice', 'true_false', 'number', 'short'];
  const BACKS = ['none', 'half', 'all'];
  const WHY_MAX = 500;
  const SEND =
    '<svg class="sp-quiz-fix-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/></svg>';
  const DONE =
    '<svg class="sp-quiz-fix-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* ── What came back ─────────────────────────────────────── */

  /** quiz-result's corrections onto the returned view: b.corrections { back, sent }, and on each question canFix and
   * fix ({ answer, why } once sent). Left as it was when the answers wait for a classmate (Writes Later).
   * @param res quiz-result's answer @param out StudentQuizModel.resultFrom's view */
  function from(res: StudentRouteReply, out: QzBack) {
    const c = res && res.corrections;
    if (!out || out.wait || !c || typeof c !== 'object' || BACKS.indexOf(c.back) < 0) return out;
    const sent = c.sent === true;
    out.corrections = { back: c.back, sent: sent, closed: c.closed === true };
    (out.questions || []).forEach((q, i) => {
      const raw = (res.questions || [])[i] || {};
      q.canFix = !sent && raw.can_fix === true && KINDS.indexOf(q.kind) >= 0;
      const f = raw.fix && typeof raw.fix === 'object' ? raw.fix : null;
      const kept = f ? w.StudentQuizModel.answerKept(q, f.answer) : undefined;
      q.fix =
        kept === undefined ? null : { answer: kept, why: typeof f!.why === 'string' ? f!.why.slice(0, WHY_MAX) : '' };
    });
    return out;
  }

  /* ── Drawing ───────────────────────────────────────────── */

  /** A question's fix being written.*/
  const draft = (q: QzReturnedQuestion): QzFixDraft => q.fixDraft || (q.fixDraft = { answer: undefined, why: '' });
  /** Whether a fix being written is an answer.*/
  const filled = (q: QzReturnedQuestion) => {
    const a = draft(q).answer;
    return a !== undefined && a !== null && !(Array.isArray(a) && !a.length) && a !== '';
  };
  const toFix = (b: QzBack | null | undefined) => ((b && b.corrections && b.questions) || []).filter(q => q.canFix);

  /** The line under Your Answers. '' with Corrections off. @param b the returned view */
  function lead(b: QzBack | null | undefined) {
    if (!b || !b.corrections) return '';
    const n = toFix(b).length;
    let words = '';
    if (b.corrections.sent) words = 'Corrections submitted.' + (b.shows === 'answers' ? ' The answers are below.' : '');
    else if (n) {
      const back = b.corrections.back;
      words =
        'Correct the ' +
        (n === 1 ? 'incorrect answer' : n + ' incorrect answers') +
        ' and explain what went wrong.' +
        (back === 'half' ? ' A correct answer earns back half the points.' : '') +
        (back === 'all' ? ' A correct answer earns back all the points.' : '');
    }
    return words ? '<p class="sp-quiz-fix-lead">' + esc(words) + '</p>' : '';
  }

  /**
   * One option of Fix It, as the quiz draws one (s/question-kinds.js optionRow).
   **/
  function option(q: QzReturnedQuestion, single: boolean, value: string, label: string, on: boolean) {
    return (
      '<button type="button" class="sp-rq-opt" role="' +
      (single ? 'radio' : 'checkbox') +
      '" aria-checked="' +
      on +
      '" data-act="quiz-fix-pick" data-q="' +
      esc(q.id) +
      '" data-value="' +
      esc(value) +
      '"><span class="sp-rq-' +
      (single ? 'dot' : 'box') +
      '" aria-hidden="true"></span><span>' +
      esc(label) +
      '</span></button>'
    );
  }

  /**
   * Fix It's control for the question's kind.
   *@param id the label's id
   */
  function control(q: QzReturnedQuestion, id: string) {
    const v = draft(q).answer;
    if (q.kind === 'choice' || q.kind === 'true_false') {
      const single = q.kind === 'true_false' || !q.multiple;
      const opts: [string, string, boolean][] =
        q.kind === 'true_false'
          ? [
              ['true', 'True', v === true],
              ['false', 'False', v === false],
            ]
          : (q.choices || []).map((c): [string, string, boolean] => [
              c.id,
              c.text,
              Array.isArray(v) && v.indexOf(c.id) >= 0,
            ]);
      return (
        '<div class="sp-rq-list" role="' +
        (single ? 'radiogroup' : 'group') +
        '" aria-labelledby="' +
        id +
        '">' +
        opts.map(o => option(q, single, o[0], o[1], !!o[2])).join('') +
        '</div>'
      );
    }
    const typed = typeof draft(q).typed === 'string' ? (draft(q).typed as string) : '';
    if (q.kind === 'number' && q.body) return withUnit(q as QzQuestion<QzNumberBody>, id, typed);
    return (
      '<input class="sp-input' +
      (q.kind === 'number' ? ' sp-quiz-number' : '') +
      '" type="text"' +
      (q.kind === 'number' ? ' inputmode="decimal" maxlength="24"' : ' maxlength="200" autocorrect="off"') +
      ' autocomplete="off" autocapitalize="off" spellcheck="false" aria-labelledby="' +
      id +
      '" data-fix-q="' +
      esc(q.id) +
      '" value="' +
      esc(typed) +
      '">' +
      (q.kind === 'number' ? '<p class="sp-quiz-hint" id="' + id + '-hint" role="status"></p>' : '')
    );
  }

  /** A Number With a Unit's Fix It, as the quiz draws its box (s/quiz-number.js): the unit beside it, and under it what
   * the box reads as ("= 2.25", or "Not a Number"). The full keyboard: a decimal pad has no "/", space or letters, and
   * a fix may be typed with its unit ("2.25 cups").
   *@param id the label's id*/
  function withUnit(q: QzQuestion<QzNumberBody>, id: string, typed: string) {
    const read = quizNumberReadBack(typed, q.body);
    const unit = q.body.unit ? '<span class="sp-quiz-unit" id="' + id + '-u">' + esc(q.body.unit) + '</span>' : '';
    return (
      '<div class="sp-quiz-num"><input class="sp-input sp-quiz-number" type="text" inputmode="text" maxlength="' +
      QUIZ_NUMBER_TEXT_MAX +
      '" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-labelledby="' +
      id +
      '"' +
      (unit ? ' aria-describedby="' + id + '-u"' : '') +
      ' data-fix-q="' +
      esc(q.id) +
      '" value="' +
      esc(typed) +
      '">' +
      unit +
      '</div><p class="sp-quiz-hint sp-quiz-read' +
      (read === 'Not a Number' ? ' is-warn' : '') +
      '" id="' +
      id +
      '-hint" role="status">' +
      esc(read) +
      '</p>'
    );
  }

  /** Under one returned answer: Fix It and What Went Wrong while it can be fixed, or the fix sent.*/
  function item(q: QzReturnedQuestion) {
    if (q.fix) {
      const M = w.StudentQuizModel;
      const why = q.fix.why ? String(q.fix.why).trim() : '';
      return (
        '<div class="sp-quiz-fixed"><p class="sp-quiz-ra-yours">' +
        esc('Correction: ' + M.describe(q, q.fix.answer)) +
        '</p>' +
        (why ? '<p class="sp-quiz-ra-yours">' + esc('What went wrong: ' + why) + '</p>' : '') +
        '</div>'
      );
    }
    if (!q.canFix) return '';
    const id = 'fx-' + esc(q.id);
    return (
      '<div class="sp-quiz-fix" data-fix-box="' +
      esc(q.id) +
      '"><span class="sp-quiz-fix-h" id="' +
      id +
      '">Correction</span>' +
      control(q, id) +
      '<label class="sp-quiz-fix-h" for="' +
      id +
      '-why">What Went Wrong</label><textarea class="sp-text" id="' +
      id +
      '-why" rows="2" maxlength="' +
      WHY_MAX +
      '" data-fix-why="' +
      esc(q.id) +
      '">' +
      esc(draft(q).why || '') +
      '</textarea></div>'
    );
  }

  /** "1 of 3 fixed".*/
  const countWords = (b: QzBack) => toFix(b).filter(filled).length + ' of ' + toFix(b).length + ' corrected';

  /** The foot: the count and Send Fixes while there is something to fix; Fixes sent once they are.
   * @param b the returned view @param [c] the screen's context (preview) */
  function foot(b: QzBack | null | undefined, c: { preview?: boolean } | null | undefined) {
    if (!b || !b.corrections) return '';
    if (b.corrections.sent)
      return (
        '<p class="sp-quiz-fix-sent" id="sp-quiz-fix-sent" role="status" tabindex="-1">' +
        DONE +
        '<span>Corrections submitted. Your teacher checks them before they count.</span></p>'
      );
    if (!toFix(b).length) return '';
    const state = b.fixState || {};
    const none = !toFix(b).some(filled);
    return (
      '<div class="sp-quiz-foot sp-quiz-fix-foot"><p class="sp-quiz-saved" id="sp-quiz-fix-count" aria-live="off">' +
      esc(c && c.preview ? 'This is a preview. Nothing is saved or sent.' : countWords(b)) +
      '</p>' +
      (state.message
        ? '<p class="sp-quiz-msg" id="sp-quiz-fix-msg" role="alert" tabindex="-1">' + esc(state.message) + '</p>'
        : '') +
      '<button type="button" class="sp-quiz-btn sp-quiz-primary sp-quiz-fix-send" data-act="quiz-fix-send"' +
      (none || state.busy || (c && c.preview) ? ' disabled' : '') +
      '>' +
      SEND +
      '<span>' +
      (state.busy ? 'Sending…' : 'Submit Corrections') +
      '</span></button></div>'
    );
  }

  /* ── Presses and typing (the student's page) ───────────── */

  let S: AssignmentsUiState | null = null;
  /** The returned view on screen with something to fix, and its quiz. */
  function open() {
    const host = w.StudentPage && (w.StudentPage as StudentPageFull).quizHost;
    const q = host && S && S.screen === 'quiz' ? host.open() : null;
    return q && q.mode === 'returned' && q.back && q.back.corrections && !q.back.corrections.sent
      ? { host: host, q: q, b: q.back }
      : null;
  }
  const questionOf = (b: QzBack, id: string) => toFix(b).filter(x => x.id === id)[0] || null;

  /** The count and Send Fixes brought up to date, in place.*/
  function refresh(b: QzBack) {
    const count = document.getElementById('sp-quiz-fix-count');
    if (count) count.textContent = countWords(b);
    const send = document.querySelector('[data-act="quiz-fix-send"]') as HTMLButtonElement | null;
    if (send) send.disabled = !toFix(b).some(filled) || !!(b.fixState || {}).busy;
  }

  /**
   * A choice pressed under Fix It.
   **/
  function pick(b: QzBack, el: Element) {
    const q = questionOf(b, el.getAttribute('data-q') || '');
    const v = (el.getAttribute('data-value') || '').slice(0, 80);
    if (!q || !v) return;
    const d = draft(q);
    if (q.kind === 'true_false') d.answer = v === 'true';
    else if ((q.choices || []).some(c => c.id === v)) d.answer = w.StudentQuizModel.choiceNext(q, d.answer, v);
    const box = document.querySelector('[data-fix-box="' + String(q.id).replace(/["\\]/g, '') + '"]');
    (box ? Array.from(box.querySelectorAll('[data-act="quiz-fix-pick"]')) : []).forEach(x => {
      const id = x.getAttribute('data-value');
      const on =
        q.kind === 'true_false' ? String(d.answer) === id : Array.isArray(d.answer) && d.answer.indexOf(id) >= 0;
      x.setAttribute('aria-checked', String(on));
      // One Tab stop for a set of radios (s/student.js rovingRadios), on the one chosen; an arrow key moves the focus.
      if (x.getAttribute('role') === 'radio') x.setAttribute('tabindex', on ? '0' : '-1');
    });
    if (box && box.contains(document.activeElement) && el instanceof HTMLElement) el.focus();
    refresh(b);
  }

  /**
   * Typing under Fix It, or What Went Wrong: kept, with no redraw.
   **/
  function typed(b: QzBack, el: HTMLInputElement) {
    const M = w.StudentQuizModel;
    const why = el.getAttribute('data-fix-why');
    const q = questionOf(b, why || el.getAttribute('data-fix-q') || '');
    if (!q) return;
    const d = draft(q);
    if (why) d.why = String(el.value).slice(0, WHY_MAX);
    else if (q.kind === 'number' && q.body) {
      // Read as the quiz reads the answer: the text as typed, kept when it is a number this question takes.
      d.typed = String(el.value);
      const r = w.StudentQuizNumber.typed(q, el);
      d.answer = r.value === null ? undefined : r.value;
      const hint = document.getElementById('fx-' + q.id + '-hint');
      if (hint) {
        hint.textContent = r.hint;
        hint.classList.toggle('is-warn', r.hint === 'Not a Number');
      }
    } else if (q.kind === 'number') {
      d.typed = String(el.value);
      const r = M.parseNumber(el.value);
      d.answer = r.ok ? r.value : undefined;
      const hint = document.getElementById('fx-' + q.id + '-hint');
      if (hint) hint.textContent = r.ok ? '' : 'Type a number, like 3.5.';
    } else {
      d.typed = String(el.value);
      d.answer = M.textValue(el.value) || undefined;
    }
    refresh(b);
  }

  /**
   * The words for a refusal.
   **/
  function refusalWords(e: string, b: QzBack, res: StudentRouteReply) {
    if (e === 'too_many') return 'FullVision is busy. Wait one minute, then choose Submit Corrections again.';
    if (e === 'bad_answer') {
      const q = (b.questions || []).filter(x => x.id === (res && res.question_id))[0];
      return 'Check your correction for Question ' + (q ? q.number : '') + ', then choose Submit Corrections again.';
    }
    if (e === 'not_fixable' || e === 'not_found') return 'These answers cannot be corrected now. Ask your teacher.';
    return 'FullVision could not be reached. Your corrections are saved here. Check the internet connection, then choose Submit Corrections again.';
  }

  /** Send Fixes, once: then the returned view is asked for again, with the fixes and the right answers.*/
  function send(at: { host: QzHost; q: QzOpen; b: QzBack }) {
    const { host, q, b } = at;
    const state = b.fixState || (b.fixState = {});
    const fixes = toFix(b)
      .filter(filled)
      .map(x => {
        const why = String(draft(x).why || '').trim();
        return Object.assign({ question_id: x.id, answer: draft(x).answer }, why ? { why: why } : {});
      });
    if (!fixes.length || state.busy) return;
    state.busy = true;
    state.message = '';
    host.paint();
    host.ask('quiz-fix', { assessment_id: q.aid, fixes: fixes }, q.student).then(res => {
      state.busy = false;
      const e = String((res && res.error) || (res && res.ok === true ? '' : 'network'));
      if (e && w.StudentQuizModel.SESSION_OVER[e] && (w.StudentPage as StudentPageFull).sessionRefused)
        return (w.StudentPage as StudentPageFull).sessionRefused({ ok: false, error: e });
      if (e) {
        state.message = refusalWords(e, b, res);
        return host.paint('#sp-quiz-fix-msg');
      }
      // Sent: the view as the server now gives it, with the fixes and, where the quiz shows them, the right answers.
      return host.ask('quiz-result', { assessment_id: q.aid }, q.student).then(again => {
        const got = w.StudentQuizModel.resultFrom(again);
        if (got && got.corrections && got.corrections.sent) host.keep(q.aid, got);
        else {
          b.corrections!.sent = true;
          toFix(b).forEach(x => {
            if (filled(x)) x.fix = { answer: draft(x).answer, why: String(draft(x).why || '').trim() };
            x.canFix = false;
          });
        }
        host.paint('#sp-quiz-fix-sent');
      });
    });
  }

  if (w.StudentPage && w.StudentPage.addScreens) {
    w.StudentPage.addScreens({
      file: 'quiz-fix',
      render: {},
      click: function (act: string | undefined, el: HTMLElement) {
        const at = act === 'quiz-fix-pick' || act === 'quiz-fix-send' ? open() : null;
        if (!at) return;
        if (act === 'quiz-fix-pick') pick(at.b, el);
        else send(at);
      },
      input: function (el: HTMLElement) {
        const at =
          el && el.getAttribute && (el.getAttribute('data-fix-q') || el.getAttribute('data-fix-why')) ? open() : null;
        if (at) typed(at.b, el as HTMLInputElement);
      },
      share: function (state: AssignmentsUiState) {
        S = state;
      },
      test: {},
    });
  }

  return { from: from, lead: lead, item: item, foot: foot, KINDS: KINDS, BACKS: BACKS, WHY_MAX: WHY_MAX };
})();

window.StudentQuizFix = StudentQuizFix; // bridge until the classic files that read it import it
