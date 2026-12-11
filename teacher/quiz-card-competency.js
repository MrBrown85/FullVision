// @ts-check
/* A quiz graded in its own card, By Competency (Quiz Answers Board, slice G5; Overrides and Math10 of the board): one
   table, a student a row and a competency a column, each cell the level (solid once confirmed or picked, dashed while
   it is only a suggestion) with the points beside it, and the student's total. A name or a level opens that student By
   Student; a cell waiting on a Text answer says which question to assess. It reads what QuizResults.model builds
   and writes nothing; every name goes through esc. Dark until the quizCard build switch is on. */
import { esc } from '../shared/html.js';

export const QuizCardCompetency = (function () {
  'use strict';

  const G = /** @type {any} */ (window);

  /** The answer a waiting cell waits on, numbered by the key as every view numbers it, or 0: on the try that matters
   * (the one that counts, or under Best of N the try the best waits on, as By Student shows it), this competency's
   * first answer To Assess, else the try's first. @param {any} m @param {any} s @param {string} tagId */
  function _waiting(m, s, tagId) {
    const { t } = G.QuizCardKit.shownTry(s);
    if (!t) return 0;
    const qs = G.QuizCardKit.keyOrder(m);
    const waits = (/** @type {any} */ q) => (t.questions[q.id] || {}).result === 'waiting';
    const at = qs.findIndex((/** @type {any} */ q) => q.tag_id === tagId && waits(q));
    return (at >= 0 ? at : qs.findIndex(waits)) + 1;
  }

  /** One cell: the level as a button to its student, or what keeps it from one. @param {any} m @param {any} s @param {any} c */
  function _cell(m, s, c) {
    const who = 'data-qq="student" data-sid="' + esc(s.sid) + '"';
    const fig = '<span class="quiz-of">' + esc(G.QuizCardLevel.evidence(c)) + '</span>';
    if (c.state === 'waiting') {
      const n = _waiting(m, s, c.tagId);
      return G.QuizCardGradeDraw.kit.btn('quiz-grade-jump', who, 'down', n ? 'Assess Question ' + n : 'Assess');
    }
    if (c.state === 'too_few')
      return '<span class="quiz-cell"><span class="quiz-none">Too Few Questions</span>' + fig + '</span>';
    const level = c.held ? c.held.level : c.suggested ? c.suggested.level : 0;
    if (!level) return '';
    const word = c.held ? G.scoreLevelText(level, c.held.mod || 0) : G.scoreLevelText(level, 0);
    return (
      '<span class="quiz-cell"><button type="button" class="quiz-lvb" ' +
      who +
      '><span class="quiz-lv quiz-lv' +
      level +
      (c.held ? '' : ' is-suggested') +
      '">' +
      esc(word) +
      '</span></button>' +
      fig +
      '</span>'
    );
  }

  /** One student's row. @param {any} m @param {any} s */
  function _row(m, s) {
    const name =
      '<th scope="row" class="quiz-name"><button type="button" class="quiz-rowbtn" data-qq="student" data-sid="' +
      esc(s.sid) +
      '">' +
      esc(s.name) +
      '</button></th>';
    if (!s.sug.tries.length || s.locked) {
      const why =
        s.status === 'EXC' ? 'Excused' : s.status === 'NS' ? 'Missing' : G.QuizCardLater.word({ m }, s) || 'Not Sent';
      return (
        '<tr class="is-off">' +
        name +
        '<td colspan="' +
        (m.tags.length + 1) +
        '"><span class="quiz-none">' +
        why +
        '</span></td></tr>'
      );
    }
    const t = s.sug.total;
    const total = t && t.state !== 'waiting' ? G.QuizCardGradeDraw.kit.outOf(t.earned, t.possible) : '';
    return (
      '<tr>' +
      name +
      s.cells.map((/** @type {any} */ c) => '<td>' + _cell(m, s, c) + '</td>').join('') +
      '<td class="quiz-fig">' +
      esc(total) +
      '</td></tr>'
    );
  }

  /** The card's body for By Competency. @param {any} v what teacher/quiz-card-grade.js reads */
  function panel(v) {
    const m = v.m;
    return (
      '<div class="quiz-panel quiz-panel-flush quiz-grade-table"><table class="quiz-rt"><caption class="sr-only">Levels by competency</caption><thead><tr><th scope="col">Student</th>' +
      m.tags.map((/** @type {any} */ t) => '<th scope="col">' + esc(t.name) + '</th>').join('') +
      '<th scope="col">Total</th></tr></thead><tbody>' +
      v.list.map((/** @type {any} */ s) => _row(m, s)).join('') +
      '</tbody></table></div>'
    );
  }

  return { panel: panel };
})();

window.QuizCardCompetency = QuizCardCompetency; // bridge until the classic files that read it import it
