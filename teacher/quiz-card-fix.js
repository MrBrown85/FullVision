// @ts-check
/* Corrections in a quiz's card (Quiz Answers Board, slice H3; the board's Corrections artboard;
   docs/decisions/2026-12-08-quiz-corrections.md). A student whose quiz came back with answers Not Right may fix them
   once, and say What Went Wrong (s/quiz-fix.js).

   - Every fix a student sent shows on its answer, whatever it did: Fixed To, in words, and What Went Wrong. A chip
     says how it went when calc.js counted it: Half Back, All Back or Fixed under None (amber, as a changed mark, with
     the Fixed To words in green), or Fix Not Right (a neutral chip and neutral words: nothing moved). A fix on an
     answer the teacher decided (Change Points, Count As Right, Full Points) shows with no chip and neutral words.
   - The card's line says "· N Sent Fixes" for every student who sent fixes on the try that counts, and "· N Changed"
     for any other changed grade; it opens the list on them ("N Students Sent Fixes"). To Grade still counts only the
     fixes that move a suggestion (a changed grade, GraderWork's own rule).
   - A returned student whose grade changed since has "Changed Since Returned" beside the name.
   - Show Answers to Everyone (QuizFixData.close) ends fixing for the quiz: every student is given the right answers,
     and the fixes already sent keep counting. It asks first, as it cannot be taken back.
   Update and Return is the card's own (teacher/quiz-card-update.js): a fix only moves a suggestion.

   Nothing here works out a grade: how each fix went is calc.js's (_quizFixed, the try's `fixed`). Text reaches the HTML
   only through esc. Dark until the quizCard build switch is on; Corrections itself waits for quizBlocks too. */
import { esc } from '../shared/html.js';

export const QuizCardFix = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** A right fix's chip, by the quiz's Points Back. */
  const BACK = /** @type {Record<string, string>} */ ({ none: 'Fixed', half: 'Half Back', all: 'All Back' });

  /** The fixes one try's student sent, by question. @param {any} raw a try as list_quiz_tries gives it */
  function byQuestion(raw) {
    /** @type {Record<string, any>} */
    const out = {};
    ((raw && raw.fixes) || []).forEach((/** @type {any} */ f) => (out[f.question_id] = f));
    return out;
  }

  /** The chip beside an answer's points: how the fix went, when calc.js counted it. @param {any} m QuizResults.model @param {any} x one answer of the card */
  function chip(m, x) {
    if (!x.fix || !x.fixed) return '';
    const no = x.fixed === 'not_right';
    const word = no ? 'Fix Not Right' : BACK[m.quiz.corrections] || BACK.none;
    return '<span class="quiz-grade-fixchip' + (no ? ' is-no' : '') + '">' + esc(word) + '</span>';
  }

  /** Under the answer, for every fix sent: Fixed To (in words, coloured by how it went) and What Went Wrong.
   * @param {any} x one answer of the card */
  function lines(x) {
    if (!x.fix) return '';
    const how = x.fixed === 'back' ? ' is-ok' : x.fixed === 'not_right' ? ' is-no' : '';
    return (
      '<div class="quiz-grade-fix"><div><span class="quiz-grade-rlabel">Fixed To</span> <span class="quiz-grade-fixans' +
      how +
      '">' +
      esc(G.QuizResults.parts.answerText(x.q, x.fix)) +
      '</span></div>' +
      (x.fix.why ? '<div><span class="quiz-grade-rlabel">What Went Wrong</span> ' + esc(x.fix.why) + '</div>' : '') +
      '</div>'
    );
  }

  /** The students who sent fixes on the try that counts, in the list's order. [] with Corrections off. @param {any} m */
  function fixers(m) {
    if (!m.quiz.corrections) return [];
    return m.students
      .filter((/** @type {any} */ s) => {
        const at = s.sug.counted && s.sug.counted.attempt_id;
        const raw = at && (s.row.tries || []).find((/** @type {any} */ t) => t.attempt_id === at);
        return !!raw && (raw.fixes || []).length > 0;
      })
      .map((/** @type {any} */ s) => s.sid);
  }

  /** Who the card's line opens the list on: the changed grades and the students who sent fixes, in the list's order.
   * @param {any} m @param {string[]} changed */
  function listed(m, changed) {
    const sent = fixers(m);
    return m.students
      .map((/** @type {any} */ s) => s.sid)
      .filter((/** @type {string} */ sid) => changed.indexOf(sid) >= 0 || sent.indexOf(sid) >= 0);
  }

  /** The card line's words: "2 Sent Fixes", "1 Changed", or both; '' with neither. @param {any} m @param {string[]} changed */
  function lineWords(m, changed) {
    const sent = fixers(m);
    const other = changed.filter(sid => sent.indexOf(sid) < 0).length;
    return [sent.length ? sent.length + ' Sent Fixes' : '', other ? other + ' Changed' : '']
      .filter(Boolean)
      .join(' · ');
  }

  /** The list filter's words: "2 Students Sent Fixes" when every one listed sent fixes, else "3 Changed Students".
   * @param {any} m @param {string[]} list */
  function onlyWords(m, list) {
    const plural = G.QuizCardGradeDraw.kit.plural;
    const sent = fixers(m);
    return list.length && list.every(sid => sent.indexOf(sid) >= 0)
      ? plural(list.length, 'Student', 'Students') + ' Sent Fixes'
      : plural(list.length, 'Changed Student', 'Changed Students');
  }

  /** Beside a student's name: "Changed Since Returned" when their grade is returned and has changed since.
   * @param {any} v the card's read @param {any} s the student shown */
  function since(v, s) {
    if (v.split.changed.indexOf(s.sid) < 0) return '';
    if (G.GradeState.stateOf(v.m.cid, s.sid, v.m.aid) !== G.GradeState.RETURNED) return '';
    return '<span class="quiz-grade-since">Changed Since Returned</span>';
  }

  /** Show Answers to Everyone, on the card's bar while students may still send fixes. @param {any} v */
  function endButton(v) {
    const m = v.m;
    if (!m.quiz.corrections || m.quiz.fixes_closed_at || m.a.isDraft || !m.sent) return '';
    return G.QuizCardGradeDraw.kit.btn('quiz-grade-btn', 'data-qfix="end"', 'accept', 'Show Answers to Everyone');
  }

  /** Show Answers to Everyone, asked first: it cannot be taken back. @param {MouseEvent} e */
  function _click(e) {
    const t = /** @type {HTMLElement} */ (e.target);
    const el = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('[data-qfix="end"]')) : null;
    const mount = el && /** @type {HTMLElement | null} */ (el.closest('[data-aid][data-cid]'));
    if (!el || !mount) return;
    const cid = mount.dataset.cid || '';
    const aid = mount.dataset.aid || '';
    G.showConfirm(
      'Show Answers to Everyone',
      'No one can send fixes after this. Every student sees the right answers as the quiz shows them, and the fixes already sent still count.',
      'Show Answers',
      'primary',
      () => Promise.resolve(G.QuizFixData.close(cid, aid)).then(() => G.QuizCardGrade.redraw(aid, '')),
    );
  }
  document.addEventListener('click', _click);

  return {
    byQuestion: byQuestion,
    chip: chip,
    lines: lines,
    fixers: fixers,
    listed: listed,
    lineWords: lineWords,
    onlyWords: onlyWords,
    since: since,
    endButton: endButton,
  };
})();

window.QuizCardFix = QuizCardFix; // bridge until the classic files that read it import it
