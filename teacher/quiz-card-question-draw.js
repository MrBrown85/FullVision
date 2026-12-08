// @ts-check
/* A quiz graded in its own card, By Question: the drawing (Quiz Answers Board, slice G4; Overrides, Math10 and
   French9 of the board). The questions down the left; on the right one question's answers folded into rows
   (teacher/quiz-card-groups.js), each with its points, its bar and the count of students who gave it, and the
   question's own buttons. It builds markup from what teacher/quiz-card-question.js reads and writes nothing. Every
   name, answer, prompt and comment goes through esc; the rest is numbers, fixed words and this file's own icons. */
window.QuizCardQuestionDraw = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const { btn: _btn, pts, icons, plural } = G.QuizCardGradeDraw.kit;
  const ptsBox = G.QuizCardKit.ptsBox;
  const ICONS = icons;

  /** How a row reads: what its answers share, or on a question with Full Points for everyone how the key marks them, so
   * the right answer still shows. @param {any} r @param {number} max */
  const _result = (r, max) => r.plain || G.quizResult(r.e, max);

  /** The mark of a row, or a dash when none of its answers counts. @param {any} r @param {number} max */
  function _mark(r, max) {
    return r.out
      ? '<span class="quiz-mk is-waiting" role="img" aria-label="Doesn’t count">–</span>'
      : G.QuizResults.parts.mark(_result(r, max));
  }

  /** The points box with its − and +: typed, or by half a point. `attrs` says which row it is, n the question's number.
   * @param {string} attrs @param {any} e @param {number} max @param {string} label @param {number} n */
  const _pts = (attrs, e, max, label, n) =>
    ptsBox({ ns: 'qq', step: 'pts', typed: 'typed', attrs: attrs, n: n }, e, max, label + ' on Question ' + n);

  /** @param {string} qid @param {string} row */
  const _attrs = (qid, row) => ' data-q="' + esc(qid) + '" data-row="' + esc(row) + '"';

  /** The questions down the left. @param {any} z */
  function _list(z) {
    return (
      '<ul class="quiz-grade-list" aria-label="Questions">' +
      z.questions
        .map((/** @type {any} */ x, /** @type {number} */ i) => {
          const fig = x.dropped
            ? 'Dropped'
            : x.full
              ? 'Full Points'
              : x.wait || x.level
                ? ''
                : x.done
                  ? x.right + ' / ' + x.done
                  : '';
          return (
            '<li><button type="button" class="quiz-grade-row qq-qrow' +
            (x.dropped ? ' is-off' : '') +
            '" data-qq="question" data-n="' +
            i +
            '" aria-current="' +
            (i === z.at) +
            '"><span class="quiz-grade-name qq-qname"><b>Question ' +
            (i + 1) +
            '</b><span>' +
            esc(x.q.prompt) +
            '</span></span>' +
            (x.wait ? '<span class="quiz-grade-chip">' + x.wait + ' to Assess</span>' : '') +
            (fig ? '<span class="quiz-grade-fig">' + esc(fig) + '</span>' : '') +
            '</button></li>'
          );
        })
        .join('') +
      '</ul>'
    );
  }

  /** Back to the Key, on a row whose points were changed. @param {any} q @param {any} r */
  function _back(q, r) {
    return !r.other &&
      !r.fixed &&
      q.kind !== 'text' &&
      r.who.some((/** @type {any} */ x) => x.v && (x.v.reason === 'answer' || x.v.reason === 'changed'))
      ? _btn(
          'quiz-grade-link',
          'data-qq="back" data-q="' + esc(q.id) + '" data-row="' + esc(r.id) + '"',
          'back',
          'Back to the Key',
        )
      : '';
  }

  /** The row's bar, and the count of who gave it with the name card over it. @param {any} r @param {boolean} open @param {number} total */
  function _count(r, open, total) {
    return (
      '<span class="qq-gbar" aria-hidden="true"><span style="width: ' +
      (100 * r.who.length) / total +
      '%"></span></span><span class="qq-gn-wrap"><button type="button" class="qq-gn" data-qq="toggle" data-row="' +
      esc(r.id) +
      '" aria-expanded="' +
      open +
      '" aria-label="' +
      esc(
        r.other ? 'Show the ' + r.who.length + ' other answers' : 'Show the ' + r.who.length + ' who gave this answer',
      ) +
      '">' +
      r.who.length +
      ICONS.chevron +
      '</button>' +
      (open ? '' : G.QuizCardQuestionOpen.card(r)) +
      '</span>'
    );
  }

  /** One row of folded answers. @param {any} z @param {any} r */
  function _group(z, r) {
    const q = z.q;
    const max = Number(q.points) || 0;
    const open = !!z.open[q.id + '|' + r.id];
    const total = z.total;
    const sids = r.who.map((/** @type {any} */ x) => x.s.sid).join(' ');
    const res = _result(r, max);
    const cls = r.out || res === 'wrong' ? '' : res === 'waiting' ? ' is-wait' : ' is-' + res;
    const fixed = r.fixed ? (q.for_everyone === 'full_points' ? pts(max) + ' / ' + pts(max) : 'Dropped') : '';
    const control =
      r.other || r.fixed
        ? '<span class="qq-fixed">' + esc(fixed) + '</span>'
        : _pts(_attrs(q.id, r.id), r.e, max, 'Points for This Answer', z.at + 1);
    const back = _back(q, r);
    return (
      '<li class="qq-group' +
      cls +
      (r.other ? ' is-other' : '') +
      '" data-k="' +
      esc(r.id) +
      '" data-sids="' +
      esc(sids) +
      '">' +
      _mark(r, max) +
      '<span class="qq-gtext">' +
      esc(r.text) +
      (r.chg ? ' <span class="qq-chg">' + esc(r.chg) + '</span>' : '') +
      (r.accept && !r.fixed && !r.other ? ' ' + G.QuizCardQuestionOpen.accept(q, r) : '') +
      (back ? ' ' + back : '') +
      '</span>' +
      control +
      _count(r, open, total) +
      (open
        ? '<div class="qq-gopen' + (r.other ? ' is-wide' : '') + '">' + G.QuizCardQuestionOpen.open(z, r) + '</div>'
        : '') +
      '</li>'
    );
  }

  /** A Text answer given once: the student, the points box, the answer and the comment. @param {any} z @param {any} r */
  function _once(z, r) {
    const q = z.q;
    const x = r.who[0];
    const max = Number(q.points) || 0;
    const key = x.attempt + '|' + q.id;
    const open = !!z.opened[key] || !!(x.v && x.v.note);
    const lv = quizByLevel(q);
    return (
      '<li class="qq-colrow' +
      (r.e == null ? ' quiz-grade-ask' : '') +
      '" data-sids="' +
      esc(x.s.sid) +
      '">' +
      (lv && !r.out ? G.QuizCardLevel.mark(x.r) : _mark(r, max)) +
      '<button type="button" class="qq-who" data-qq="student" data-sid="' +
      esc(x.s.sid) +
      '">' +
      esc(x.s.name) +
      '</button>' +
      (lv
        ? x.a && !r.out
          ? G.QuizCardLevel.pick(x.attempt, q, x.a, 'Level for ' + x.s.name + ' on Question ' + (z.at + 1))
          : ''
        : _pts(_attrs(q.id, r.id), r.e, max, 'Points for ' + x.s.name, z.at + 1)) +
      '<div class="quiz-yours">' +
      esc(r.text) +
      (r.accept ? ' ' + G.QuizCardQuestionOpen.accept(q, r) : '') +
      '</div>' +
      (open ? G.QuizCardQuestionOpen.noteOne(z, x) : '') +
      _btn(
        'quiz-grade-link',
        'data-qq="comment" data-row="' +
          esc(r.id) +
          '" aria-expanded="' +
          open +
          '" aria-label="' +
          esc((open ? 'Remove Comment' : 'Add a Comment') + ' for ' + x.s.name + ' on Question ' + (z.at + 1)) +
          '"',
        open ? 'remove' : 'comment',
        open ? 'Remove Comment' : 'Add a Comment',
      ) +
      '</li>'
    );
  }

  /** The bar over the answers: how many of those assessed are right. @param {any} z */
  function _meter(z) {
    const l = z.layout;
    return z.q.for_everyone || quizByLevel(z.q)
      ? ''
      : l.done
        ? '<div class="qq-meter"><span class="quiz-track" role="img" aria-label="' +
          l.right +
          ' of ' +
          l.done +
          ' right"><span class="quiz-fill" style="width: ' +
          Math.round((100 * l.right) / l.done) +
          '%"></span></span><span class="quiz-fig">' +
          l.right +
          ' of ' +
          l.done +
          ' right</span></div>'
        : '';
  }

  /** The panel's own buttons, or what has been done to the whole question. @param {any} z */
  function _acts(z) {
    const q = z.q;
    if (q.for_everyone)
      return (
        '<div class="qq-acts qq-state"><span class="qq-chg">' +
        (q.for_everyone === 'full_points' ? 'Full Points for Everyone' : 'Dropped for Everyone') +
        '</span>' +
        _btn('quiz-grade-btn is-quiet', 'data-qq="restore"', 'back', 'Put It Back') +
        '</div>'
      );
    return (
      '<div class="qq-acts">' +
      (quizByLevel(q) ? '' : _btn('quiz-grade-btn is-quiet', 'data-qq="full"', 'check', 'Give Everyone Full Points')) +
      _btn('quiz-grade-btn is-quiet', 'data-qq="drop"', 'drop', 'Drop This Question') +
      '</div>'
    );
  }

  /** @param {string} d */
  const _svg = d =>
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    d +
    '</svg>';
  const PS = {
    book: _svg(
      '<path d="M8 4c-1.5-1.2-3.5-1.5-6.5-1.5v10c3 0 5 .3 6.5 1.5 1.5-1.2 3.5-1.5 6.5-1.5v-10c-3 0-5 .3-6.5 1.5z"/><path d="M8 4v10"/>',
    ),
    show: _svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
    hide: _svg(
      '<path d="M1.5 8S4 3.5 8 3.5c1.2 0 2.3.4 3.2.9M14.5 8S12 12.5 8 12.5c-1.2 0-2.3-.4-3.2-.9"/><path d="M2.5 13.5l11-11"/>',
    ),
  };

  /** The passage the open question sits under (slice T7): its title, and Show Passage or Hide Passage with its text.
   * A passage scores nothing. @param {any} z */
  // html-safe: the passage's title and text through esc
  function _passage(z) {
    const p = z.passage;
    if (!p) return '';
    const id = 'qq-ps-' + esc(z.aid);
    return (
      '<div class="qq-ps"><div class="qq-ps-top"><span class="qq-ps-h">' +
      PS.book +
      '<span>' +
      esc(p.title) +
      '</span></span><button type="button" class="quiz-grade-btn is-quiet" data-qq="passage" aria-expanded="' +
      z.psShown +
      '" aria-controls="' +
      id +
      '">' +
      (z.psShown ? PS.hide + 'Hide Passage' : PS.show + 'Show Passage') +
      '</button></div><div class="qq-ps-t" id="' +
      id +
      '"' +
      (z.psShown ? '' : ' hidden') +
      '>' +
      esc(p.text) +
      '</div></div>'
    );
  }

  /** The open question's heading and its Previous and Next buttons. @param {any} z */
  function _head(z) {
    const q = z.q;
    return (
      '<section class="quiz-grade-panel" aria-labelledby="quiz-grade-title-' +
      esc(z.aid) +
      '"><div class="quiz-grade-head"><h3 class="quiz-grade-title qq-title" id="quiz-grade-title-' +
      esc(z.aid) +
      '" tabindex="-1"><b>Question ' +
      (z.at + 1) +
      '</b><span class="qq-prompt">' +
      esc(q.prompt) +
      '</span></h3><div class="quiz-grade-tools"><button type="button" class="quiz-grade-btn is-quiet is-icon" data-qq="step" data-by="-1" aria-label="Previous Question"' +
      (z.at > 0 ? '' : ' disabled') +
      '>' +
      ICONS.prev +
      '</button><button type="button" class="quiz-grade-btn" data-qq="step" data-by="1"' +
      (z.at < z.questions.length - 1 ? '' : ' disabled') +
      '>Next Question' +
      ICONS.next +
      '</button></div></div>'
    );
  }

  /** The card's body for a question: the questions and the one open. @param {any} z what teacher/quiz-card-question.js reads */
  function panel(z) {
    const q = z.q;
    const l = z.layout;
    const meter = _meter(z);
    return (
      '<div class="quiz-grade-split">' +
      _list(z) +
      _head(z) +
      '<div class="quiz-grade-body">' +
      _passage(z) +
      meter +
      _acts(z) +
      G.QuizCardOverride.undoBar(z.aid, q.id) +
      (l.rows.length
        ? '<ul class="qq-groups">' + l.rows.map((/** @type {any} */ r) => _group(z, r)).join('') + '</ul>'
        : '') +
      (l.once.length
        ? (l.rows.length
            ? '<h4 class="qq-subhead">' +
              esc(plural(l.once.length, 'Answer Given Once', 'Answers Given Once')) +
              '</h4>'
            : '') +
          '<ol class="qq-col">' +
          l.once.map((/** @type {any} */ r) => _once(z, r)).join('') +
          '</ol>'
        : '') +
      '</div></section></div>'
    );
  }

  return { panel: panel, kit: { pts: _pts, attrs: _attrs, btn: _btn } };
})();
