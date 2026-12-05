// @ts-check
/* A quiz graded in its own card, By Question: what opens under an answer row and the name card over its count (Quiz
   Answers Board, slice G4). Part of teacher/quiz-card-question-draw.js, which loads first and hands over its points box
   and buttons. Every name, answer and comment goes through esc. */
window.QuizCardQuestionOpen = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const { pts: _pts, attrs: _attrs, btn: _btn } = G.QuizCardQuestionDraw.kit;
  const NAMES_SHOWN = 12;

  /** The comment on a row and its switch. @param {any} z @param {any} r */
  function _note(z, r) {
    const key = _attrs(z.q.id, r.id);
    const on = z.only(r);
    const side = (/** @type {boolean} */ me, /** @type {string} */ word) =>
      '<button type="button" class="seg-btn" data-qq="who"' +
      key +
      ' data-only="' +
      me +
      '" aria-pressed="' +
      (on === me) +
      '">' +
      word +
      '</button>';
    const label = 'Comment for all ' + r.who.length + ' who gave this answer';
    return (
      '<div class="quiz-grade-note"><textarea class="rsg-overall-comment" rows="2" data-qq="gnote"' +
      key +
      ' placeholder="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '">' +
      esc(z.note(r)) +
      '</textarea><div class="seg seg-sm" role="group" aria-label="Who sees this comment">' +
      side(false, 'For the Student') +
      side(true, 'Only Me') +
      '</div></div>'
    );
  }

  /** The name card that shows over a row's count: who gave the answer. @param {any} r */
  function _card(r) {
    const names = r.who
      .slice(0, NAMES_SHOWN)
      .map(
        (/** @type {any} */ x) =>
          '<li>' +
          (r.other ? '<span class="qq-otext">' + esc(x.text) + '</span>' : '') +
          '<button type="button" class="qq-who" tabindex="-1" data-qq="student" data-sid="' +
          esc(x.s.sid) +
          '">' +
          esc(x.s.name) +
          '</button></li>',
      )
      .join('');
    const more =
      r.who.length > NAMES_SHOWN
        ? _btn(
            'quiz-grade-link',
            'data-qq="toggle" tabindex="-1" data-row="' + esc(r.id) + '"',
            'chevron',
            'Show All ' + r.who.length,
          )
        : '';
    return '<div class="qq-peek" role="tooltip"><ul class="qq-peek-names">' + names + '</ul>' + more + '</div>';
  }

  /** Other Answers opened: each one with its points. @param {any} q @param {any} r */
  function _others(q, r) {
    const max = Number(q.points) || 0;
    return (
      '<ul class="qq-others">' +
      r.others
        .map(
          (/** @type {any} */ o) =>
            '<li class="qq-orow" data-sids="' +
            esc(o.who[0].s.sid) +
            '"><span class="qq-otext">' +
            esc(o.text) +
            '</span><button type="button" class="qq-who" data-qq="student" data-sid="' +
            esc(o.who[0].s.sid) +
            '">' +
            esc(o.who[0].s.name) +
            '</button>' +
            (o.accept ? _accept(q, o) : '') +
            _pts(_attrs(q.id, o.id), o.e, max, 'Points for ' + o.who[0].s.name) +
            '</li>',
        )
        .join('') +
      '</ul>'
    );
  }

  /** What opens under a row: for Other Answers each one with its points, else what can be taken back, the comment and the names.
   * @param {any} z @param {any} r */
  function _open(z, r) {
    const q = z.q;
    if (r.other) return _others(q, r);
    const take = (r.take || [])
      .map((/** @type {any} */ t) =>
        _btn(
          'quiz-grade-link',
          'data-qq="stop" data-q="' +
            esc(q.id) +
            '" data-form="' +
            esc(JSON.stringify(t.form)) +
            '" data-raw="' +
            esc(t.raw) +
            '"',
          'back',
          'Stop Counting “' + t.raw + '”',
        ),
      )
      .join('');
    const names = r.who
      .map(
        (/** @type {any} */ x) =>
          '<li><button type="button" class="qq-who" data-qq="student" data-sid="' +
          esc(x.s.sid) +
          '">' +
          esc(x.s.name) +
          '</button></li>',
      )
      .join('');
    return (
      (take ? '<div class="qq-takeout">' + take + '</div>' : '') +
      _note(z, r) +
      _btn(
        'quiz-grade-link qq-obs',
        'data-qu="observe" data-q="' + esc(q.id) + '" data-row="' + esc(r.id) + '"',
        'pencil',
        'Record an Observation for These ' + r.who.length,
      ) +
      '<ul class="qq-names">' +
      names +
      '</ul>'
    );
  }

  /** Count As Right, on an answer that is not right. @param {any} q @param {any} r */
  function _accept(q, r) {
    return _btn(
      'quiz-grade-link qq-acc',
      'data-qq="accept" data-q="' + esc(q.id) + '" data-row="' + esc(r.id) + '"',
      'accept',
      'Count As Right',
    );
  }

  /** One student's comment on their own answer and its switch. @param {any} z @param {any} x */
  function _noteOne(z, x) {
    const key = ' data-attempt="' + esc(x.attempt) + '" data-q="' + esc(z.q.id) + '"';
    const on = z.onlyOne(x);
    const label = 'Comment for ' + x.s.first + ' on Question ' + (z.at + 1);
    const side = (/** @type {boolean} */ me, /** @type {string} */ word) =>
      '<button type="button" class="seg-btn" data-qq="owho"' +
      key +
      ' data-only="' +
      me +
      '" aria-pressed="' +
      (on === me) +
      '">' +
      word +
      '</button>';
    return (
      '<div class="quiz-grade-note qq-span"><textarea class="rsg-overall-comment" rows="2" data-qq="note"' +
      key +
      ' placeholder="' +
      esc(label) +
      '" aria-label="' +
      esc(label) +
      '">' +
      esc(x.v && x.v.note ? x.v.note : '') +
      '</textarea><div class="seg seg-sm" role="group" aria-label="Who sees this comment">' +
      side(false, 'For the Student') +
      side(true, 'Only Me') +
      '</div></div>'
    );
  }

  /** The words a Drop asks with: what the quiz becomes out of, and a competency left with fewer than three questions.
   * @param {any} z */
  function _dropText(z) {
    const { m, q } = z;
    const live = z.questions
      .filter((/** @type {any} */ x) => !x.dropped && x.q !== q)
      .map((/** @type {any} */ x) => x.q);
    const out = live.reduce((/** @type {number} */ n, /** @type {any} */ x) => n + (Number(x.points) || 0), 0);
    const left = live.filter((/** @type {any} */ x) => x.tag_id === q.tag_id && Number(x.points) > 0).length;
    const tag = m.tags.find((/** @type {any} */ t) => t.id === q.tag_id);
    const few = !m.points && tag && Number(q.points) > 0 && left < 3 && left >= 2;
    return (
      'Drop Question ' +
      (z.at + 1) +
      '? It counts for no one and the quiz becomes out of ' +
      G.formatPoints(out) +
      '.' +
      (few
        ? ' ' +
          tag.name +
          ' would have ' +
          left +
          ' questions left, too few to suggest a level, so you pick its level yourself.'
        : '') +
      ' Every student keeps their answer, and you can bring it back.'
    );
  }

  return { dropText: _dropText, open: _open, card: _card, accept: _accept, noteOne: _noteOne };
})();
