// @ts-check
/* A quiz graded in its own card, By Question: the drawing (Quiz Answers Board, slice G4; Overrides, Math10 and
   French9 of the board). The questions down the left; on the right one question's answers folded into rows
   (teacher/quiz-card-groups.js), each with its points, its bar and the count of students who gave it, and the
   question's own buttons. It builds markup from what teacher/quiz-card-question.js reads and writes nothing. Every
   name, answer, prompt and comment goes through esc; the rest is numbers, fixed words and this file's own icons. */
window.QuizCardQuestionDraw = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const { btn: _btn, pts, icons } = G.QuizCardGradeDraw.kit;
  const SVG = '<svg class="quiz-grade-icon" viewBox="0 0 16 16" aria-hidden="true">';
  /** @type {Record<string, string>} */
  const ICONS = Object.assign({}, icons, {
    chevron: SVG + '<path d="M4 6l4 4 4-4"/></svg>',
    accept: SVG + '<circle cx="8" cy="8" r="6"/><path d="M5.5 8.2l1.8 1.8 3.2-3.5"/></svg>',
    drop: SVG + '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
  });
  const NAMES_SHOWN = 12;

  /** @param {number | null} e @param {number} max */
  const _result = (e, max) => (e == null ? 'waiting' : e >= max ? 'right' : e > 0 ? 'partly' : 'wrong');
  /** @param {number} n @param {string} one @param {string} many */
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  /** The mark of a row: what its answers share, or a dash when none of them counts. @param {any} r @param {number} max */
  function _mark(r, max) {
    return r.out
      ? '<span class="quiz-mk is-waiting" role="img" aria-label="Doesn’t count">–</span>'
      : G.QuizResults.parts.mark(_result(r.e, max));
  }

  /** The points box with its − and +: typed, or by half a point. `attrs` says which row it is. @param {string} attrs @param {any} e @param {number} max @param {string} label */
  function _pts(attrs, e, max, label) {
    const has = e != null;
    return (
      '<span class="quiz-grade-pts" role="group" aria-label="' +
      esc(label) +
      '"><button type="button" class="quiz-grade-pts-btn" data-qq="pts" data-by="-0.5"' +
      attrs +
      ' aria-label="Half a Point Less"' +
      (has && e <= 0 ? ' disabled' : '') +
      '>−</button><input class="quiz-grade-pts-box" type="text" inputmode="decimal" placeholder="–" data-qq="typed"' +
      attrs +
      ' data-max="' +
      max +
      '" value="' +
      (has ? esc(pts(e)) : '') +
      '" aria-label="' +
      esc(label) +
      '"><span class="quiz-grade-pts-max">/ ' +
      esc(pts(max)) +
      '</span><button type="button" class="quiz-grade-pts-btn" data-qq="pts" data-by="0.5"' +
      attrs +
      ' aria-label="Half a Point More"' +
      (has && e >= max ? ' disabled' : '') +
      '>+</button></span>'
    );
  }

  /** @param {string} qid @param {string} row */
  const _attrs = (qid, row) => ' data-q="' + esc(qid) + '" data-row="' + esc(row) + '"';

  /** The questions down the left. @param {any} z */
  function _list(z) {
    return (
      '<ul class="quiz-grade-list" aria-label="Questions">' +
      z.questions
        .map((/** @type {any} */ x, /** @type {number} */ i) => {
          const fig = x.dropped ? 'Dropped' : x.wait ? '' : x.done ? x.right + ' / ' + x.done : '';
          return (
            '<li><button type="button" class="quiz-grade-row' +
            (x.dropped ? ' is-off' : '') +
            '" data-qq="question" data-n="' +
            i +
            '" aria-current="' +
            (i === z.at) +
            '"><span class="quiz-grade-name"><b>Question ' +
            (i + 1) +
            '</b> ' +
            esc(x.q.prompt) +
            '</span>' +
            (x.wait ? '<span class="quiz-grade-chip">' + x.wait + ' to Assess</span>' : '') +
            (fig ? '<span class="quiz-grade-fig">' + esc(fig) + '</span>' : '') +
            '</button></li>'
          );
        })
        .join('') +
      '</ul>'
    );
  }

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

  /** The name card that shows over a row's count: who gave the answer. @param {any} r @param {boolean} open */
  function _card(r, open) {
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
      r.who.length > NAMES_SHOWN && !open
        ? _btn(
            'quiz-grade-link',
            'data-qq="toggle" tabindex="-1" data-row="' + esc(r.id) + '"',
            'chevron',
            'Show All ' + r.who.length,
          )
        : '';
    return '<div class="qq-peek" role="tooltip"><ul class="qq-peek-names">' + names + '</ul>' + more + '</div>';
  }

  /** What opens under a row: for Other Answers each one with its points, else what can be taken back, the comment and the names.
   * @param {any} z @param {any} r */
  function _open(z, r) {
    const q = z.q;
    const max = Number(q.points) || 0;
    if (r.other)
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

  /** One row of folded answers. @param {any} z @param {any} r */
  function _group(z, r) {
    const q = z.q;
    const max = Number(q.points) || 0;
    const open = !!z.open[q.id + '|' + r.id];
    const total = z.total || 1;
    const sids = r.who.map((/** @type {any} */ x) => x.s.sid).join(' ');
    const cls = r.out ? '' : r.e == null ? ' is-wait' : r.e >= max ? ' is-right' : r.e > 0 ? ' is-partly' : '';
    const fixed = r.fixed ? (q.for_everyone === 'full_points' ? pts(max) + ' / ' + pts(max) : 'Dropped') : '';
    const control =
      r.other || r.fixed
        ? '<span class="qq-fixed">' + esc(fixed) + '</span>'
        : _pts(_attrs(q.id, r.id), r.e, max, 'Points for this answer');
    const back =
      !r.other &&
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
      (r.accept && !r.fixed && !r.other ? ' ' + _accept(q, r) : '') +
      (back ? ' ' + back : '') +
      '</span>' +
      control +
      '<span class="qq-gbar" aria-hidden="true"><span style="width: ' +
      Math.round((100 * r.who.length) / total) +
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
      (open ? '' : _card(r, false)) +
      '</span>' +
      (open ? '<div class="qq-gopen' + (r.other ? ' is-wide' : '') + '">' + _open(z, r) + '</div>' : '') +
      '</li>'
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

  /** A Text answer given once: the student, the points box, the answer and the comment. @param {any} z @param {any} r */
  function _once(z, r) {
    const q = z.q;
    const x = r.who[0];
    const max = Number(q.points) || 0;
    const key = x.attempt + '|' + q.id;
    const open = !!z.opened[key] || !!(x.v && x.v.note);
    return (
      '<li class="qq-colrow' +
      (r.e == null ? ' quiz-grade-ask' : '') +
      '" data-sids="' +
      esc(x.s.sid) +
      '">' +
      _mark(r, max) +
      '<button type="button" class="qq-who" data-qq="student" data-sid="' +
      esc(x.s.sid) +
      '">' +
      esc(x.s.name) +
      '</button>' +
      _pts(_attrs(q.id, r.id), r.e, max, 'Points for ' + x.s.name) +
      '<div class="quiz-yours">' +
      esc(r.text) +
      '</div>' +
      (open ? _noteOne(z, x) : '') +
      _btn(
        'quiz-grade-link',
        'data-qq="comment" data-row="' + esc(r.id) + '" aria-expanded="' + open + '"',
        open ? 'remove' : 'comment',
        open ? 'Remove Comment' : 'Add a Comment',
      ) +
      '</li>'
    );
  }

  /** The panel's own buttons, or what has been done to the whole question. @param {any} z */
  function _acts(z) {
    const q = z.q;
    if (q.for_everyone)
      return (
        '<div class="quiz-undo qq-state" role="status"><span>' +
        (q.for_everyone === 'full_points' ? 'Full points for everyone.' : 'Dropped. It counts for no one.') +
        '</span><button type="button" data-qq="restore">Put It Back</button></div>'
      );
    return (
      '<div class="qq-acts">' +
      _btn('quiz-grade-btn is-quiet', 'data-qq="full"', 'check', 'Give Everyone Full Points') +
      _btn('quiz-grade-btn is-quiet', 'data-qq="drop"', 'drop', 'Drop This Question') +
      '</div>'
    );
  }

  /** The card's body for a question: the questions and the one open. @param {any} z what teacher/quiz-card-question.js reads */
  function panel(z) {
    const q = z.q;
    const l = z.layout;
    const meter = q.for_everyone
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
    return (
      '<div class="quiz-grade-split">' +
      _list(z) +
      '<section class="quiz-grade-panel" aria-labelledby="quiz-grade-title-' +
      esc(z.aid) +
      '"><div class="quiz-grade-head"><h3 class="quiz-grade-title" id="quiz-grade-title-' +
      esc(z.aid) +
      '" tabindex="-1"><b>Question ' +
      (z.at + 1) +
      '</b> <span class="qq-prompt">' +
      esc(q.prompt) +
      '</span></h3><div class="quiz-grade-tools"><button type="button" class="quiz-grade-btn is-quiet is-icon" data-qq="step" data-by="-1" aria-label="Previous Question"' +
      (z.at > 0 ? '' : ' disabled') +
      '>' +
      ICONS.prev +
      '</button><button type="button" class="quiz-grade-btn" data-qq="step" data-by="1"' +
      (z.at < z.questions.length - 1 ? '' : ' disabled') +
      '>Next Question' +
      ICONS.next +
      '</button></div></div><div class="quiz-grade-body">' +
      meter +
      _acts(z) +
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

  return { panel: panel, plural: plural };
})();
