// @ts-check
/* A quiz graded in its own card, By Student: the drawing (Quiz Answers Board, slice G3; Overrides, Letter and
   Careers8 of the board). It builds markup from the view teacher/quiz-card-grade.js reads out of
   QuizResults.model and writes nothing. Every name, answer, prompt and note goes through esc; the rest is numbers,
   fixed words and this file's own icons. Dark until the quizCard build switch is on. */
window.QuizCardGradeDraw = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const SVG = '<svg class="quiz-grade-icon" viewBox="0 0 16 16" aria-hidden="true">';
  /** @type {Record<string, string>} */
  const ICONS = {
    person: LINE_ICONS.student,
    lock: LINE_ICONS.lock,
    reopen: LINE_ICONS.undo,
    results: LINE_ICONS.results,
    send: LINE_ICONS.send,
    excused: LINE_ICONS.excused,
    late: LINE_ICONS.late,
    missing: LINE_ICONS.missing,
    list: SVG + '<path d="M6 4h7.5M6 8h7.5M6 12h7.5M2.5 4h.5M2.5 8h.5M2.5 12h.5"/></svg>',
    tag: SVG + '<path d="M1.5 9.5V2.5a1 1 0 0 1 1-1h7l5 5v3l-5 5-4-4z"/></svg>',
    check: SVG + '<path d="M3 8.5l3 3 7-7"/></svg>',
    next: SVG + '<path d="M6 3.5L10.5 8 6 12.5"/></svg>',
    prev: SVG + '<path d="M10 3.5L5.5 8l4.5 4.5"/></svg>',
    down: SVG + '<path d="M8 2.5v11M3.5 9L8 13.5 12.5 9"/></svg>',
    comment: SVG + '<path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>',
    remove: SVG + '<path d="M4 4l8 8M12 4l-8 8"/></svg>',
    back: SVG + '<path d="M5.5 3L2.5 6l3 3"/><path d="M2.5 6h7a4 4 0 0 1 0 8H7"/></svg>',
    pencil: SVG + '<path d="M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z"/></svg>',
    chevron: SVG + '<path d="M4 6l4 4 4-4"/></svg>',
    accept: SVG + '<circle cx="8" cy="8" r="6"/><path d="M5.5 8.2l1.8 1.8 3.2-3.5"/></svg>',
    drop: SVG + '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>',
    out: SVG + '<circle cx="8" cy="8" r="6"/><path d="M3.8 12.2l8.4-8.4"/></svg>',
  };
  const STATUSES = {
    NS: { word: 'Missing', icon: 'missing', on: 'is-ns' },
    EXC: { word: 'Excused', icon: 'excused', on: 'is-exc' },
    LATE: { word: 'Late', icon: 'late', on: 'is-late' },
  };

  /** @type {(n: number, one: string, many: string) => string} */
  const plural = G.QuizCardDraw.plural;
  /** @param {number} v */
  const pts = v => String(G.formatPoints(v));
  /** @param {number} earned @param {number} possible */
  const outOf = (earned, possible) => pts(earned) + ' / ' + pts(possible);

  /** A button with its icon and word. @param {string} cls @param {string} data @param {string} icon @param {string} word @param {boolean} [off] */
  function _btn(cls, data, icon, word, off) {
    return (
      '<button type="button" class="' +
      cls +
      '" ' +
      data +
      (off ? ' disabled' : '') +
      '>' +
      ICONS[icon] +
      esc(word) +
      '</button>'
    );
  }

  /** The points box: −, the box, / max and +; typed, or by half a point; dashed while it has no points. `ns` names
   * the data attribute the card's handlers read (qg or qq), `step` and `typed` the action of the buttons and of the box,
   * and `attrs` which answer or row it is. @param {{ ns: string, step: string, typed: string, attrs: string }} o
   * @param {number | null} value @param {number} max @param {string} label */
  function ptsBox(o, value, max, label) {
    const has = value != null;
    const at = o.attrs + ' data-max="' + max + '"';
    const step = (/** @type {number} */ by, /** @type {string} */ word, /** @type {boolean} */ off) =>
      '<button type="button" class="quiz-grade-pts-btn" data-' +
      o.ns +
      '="' +
      o.step +
      '" data-by="' +
      by +
      '"' +
      at +
      ' aria-label="' +
      word +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      (by < 0 ? '−' : '+') +
      '</button>';
    return (
      '<span class="quiz-grade-pts" role="group" aria-label="' +
      esc(label) +
      '">' +
      step(-0.5, 'Half a Point Less', has && Number(value) <= 0) +
      '<input class="quiz-grade-pts-box" type="text" inputmode="decimal" placeholder="–" data-' +
      o.ns +
      '="' +
      o.typed +
      '"' +
      at +
      ' value="' +
      (has ? esc(pts(Number(value))) : '') +
      '" aria-label="' +
      esc(label) +
      '"><span class="quiz-grade-pts-max">/ ' +
      esc(pts(max)) +
      '</span>' +
      step(0.5, 'Half a Point More', has && Number(value) >= max) +
      '</span>'
    );
  }

  /** A comment and its For the Student / Only Me switch: on one student's answer, or on everyone in a By Question row.
   * @param {{ ns: string, note: string, who: string, attrs: string, onlyMe: boolean, label: string, text: string, cls?: string }} o */
  function noteBox(o) {
    const side = (/** @type {boolean} */ me, /** @type {string} */ icon, /** @type {string} */ word) =>
      '<button type="button" class="seg-btn" data-' +
      o.ns +
      '="' +
      o.who +
      '"' +
      o.attrs +
      ' data-only="' +
      me +
      '" aria-pressed="' +
      (o.onlyMe === me) +
      '">' +
      ICONS[icon] +
      word +
      '</button>';
    return (
      '<div class="quiz-grade-note' +
      (o.cls ? ' ' + o.cls : '') +
      '"><textarea class="rsg-overall-comment" rows="2" data-' +
      o.ns +
      '="' +
      o.note +
      '"' +
      o.attrs +
      ' data-only="' +
      o.onlyMe +
      '" placeholder="' +
      esc(o.label) +
      '" aria-label="' +
      esc(o.label) +
      '">' +
      esc(o.text) +
      '</textarea><div class="seg seg-sm" role="group" aria-label="Who sees this comment">' +
      side(false, 'person', 'For the Student') +
      side(true, 'lock', 'Only Me') +
      '</div></div>'
    );
  }

  /** An Undo bar's button. @param {string} data */
  const undoBtn = data => '<button type="button" ' + data + '>' + ICONS.reopen + 'Undo</button>';

  /* ── The bar and the list ──────────────────────────────────── */

  /** @param {any} v */
  function _bar(v) {
    const view = (
      /** @type {string} */ icon,
      /** @type {string} */ word,
      /** @type {boolean} */ on,
      /** @type {string} */ id,
    ) =>
      '<button type="button" class="seg-btn" aria-pressed="' +
      on +
      '"' +
      (id ? ' data-qq="view" data-view="' + id + '"' : ' disabled') +
      '>' +
      ICONS[icon] +
      esc(word) +
      '</button>';
    const undo = v.undo
      ? '<div class="quiz-undo" role="status"><span>' +
        esc(G.QuizCardUndo.text(v)) +
        '</span>' +
        undoBtn('data-qg="undo"') +
        '</div>'
      : '';
    const confirm = v.confirm
      ? _btn(
          'btn btn-primary quiz-grade-confirm',
          'data-qg="confirm"',
          'check',
          'Confirm ' + plural(v.confirm, 'Student', 'Students'),
        )
      : '';
    return (
      '<div class="quiz-grade-bar"><div class="seg quiz-grade-views" role="group" aria-label="Grade this quiz">' +
      view('person', 'By Student', v.view === 'student', 'student') +
      view('list', 'By Question', v.view === 'question', 'question') +
      (v.kind === 'levels' ? view('tag', 'By Competency', v.view === 'competency', 'competency') : '') +
      '</div><div class="quiz-grade-bar-end">' +
      _btn('quiz-grade-btn is-quiet', 'data-qg="results"', 'results', 'Results Screen') +
      undo +
      G.QuizCardUpdate.bar(v) +
      confirm +
      '</div></div>'
    );
  }

  /** What a student's total reads, or null while a Text answer waits: the counted try's points, and on a points quiz
   * the score (saved, or suggested) out of the student's own total, as calc.js reads it. @param {any} v @param {any} s */
  function _total(v, s) {
    if (!s.sug.counted || s.sug.total.state === 'waiting') return null;
    if (v.kind !== 'score') return { text: outOf(s.sug.total.earned, s.sug.total.possible), held: false };
    const held = s.heldPoints != null;
    const value = held ? s.heldPoints.value : s.sug.score;
    if (value == null) return null;
    const r = G.studentPointsReading(v.m.cid, s.sid, v.m.a, value, held ? undefined : s.sug.outOf);
    return { text: r.score + ' / ' + r.outOf, score: r.score, outOf: r.outOf, percent: r.percent, held: held };
  }

  /** The words on a student's row in the list. @param {any} v @param {any} s */
  function _figure(v, s) {
    if (s.status === 'EXC') return '<span class="quiz-grade-fig">Excused</span>';
    if (s.status === 'NS') return '<span class="quiz-grade-fig">Missing</span>';
    if (!s.sug.tries.length)
      return (
        '<span class="quiz-grade-fig">' +
        (s.row.reopened ? 'Reopened' : s.row.in_progress ? 'Answering Now' : 'Not Sent') +
        '</span>'
      );
    if (v.kind === 'mark') return _markFigure(s);
    const total = _total(v, s);
    return total
      ? '<span class="quiz-grade-fig">' + esc(total.text) + '</span>'
      : '<span class="quiz-grade-chip">To Assess</span>';
  }

  /** A Complete/Incomplete student's row: the mark, or the blanks that keep a suggestion from being Complete. @param {any} s */
  function _markFigure(s) {
    const held = s.heldPoints;
    if (held == null && s.sug.counted && s.sug.counted.blank)
      return '<span class="quiz-grade-chip">' + esc(plural(s.sug.counted.blank, 'Blank', 'Blanks')) + '</span>';
    const done = held == null ? s.sug.complete : held.value > 0;
    return '<span class="quiz-grade-fig">' + (done ? 'Complete' : 'Incomplete') + '</span>';
  }

  /** @param {any} v */
  function _list(v) {
    return (
      '<ul class="quiz-grade-list" aria-label="Students">' +
      G.QuizCardUpdate.only(v) +
      G.QuizCardUpdate.shown(v)
        .map(
          (/** @type {any} */ s) =>
            '<li><button type="button" class="quiz-grade-row' +
            (s.sug.tries.length && s.status !== 'EXC' ? '' : ' is-off') +
            '" data-qg="student" data-sid="' +
            esc(s.sid) +
            '" aria-current="' +
            (s === v.s) +
            '"><span class="quiz-grade-name">' +
            esc(s.name) +
            '</span>' +
            _figure(v, s) +
            '</button></li>',
        )
        .join('') +
      '</ul>'
    );
  }

  /* ── The head, the status and the grade ────────────────────── */

  /** @param {any} v */
  function _head(v) {
    const s = v.s;
    const sent = s.sug.tries.length > 0 && s.status !== 'EXC';
    const t = sent && v.kind !== 'mark' ? _total(v, s) : null;
    const total = t
      ? '<span class="quiz-grade-total">' + esc(t.text) + (v.kind === 'score' ? ' · ' + esc(t.percent) : '') + '</span>'
      : '';
    const tries =
      s.sug.tries.length > 1
        ? '<span class="quiz-tag">' +
          esc((s.sug.mode === 'best' ? 'Best' : 'Latest') + ' of ' + s.sug.tries.length + ' Tries') +
          '</span>'
        : '';
    const reopen =
      !v.m.a.isDraft && s.sug.tries.length && !s.row.reopened && !s.locked
        ? _btn(
            'quiz-grade-btn is-quiet',
            'data-qg="reopen" data-sid="' + esc(s.sid) + '"',
            'reopen',
            'Reopen for ' + s.first,
          )
        : '';
    return (
      '<div class="quiz-grade-head"><h3 class="quiz-grade-title" id="quiz-grade-title-' +
      esc(v.m.aid) +
      '" tabindex="-1">' +
      esc(s.name) +
      '</h3>' +
      total +
      tries +
      (s.row.reopened ? '<span class="quiz-tag">Reopened</span>' : '') +
      '<div class="quiz-grade-tools">' +
      reopen +
      '<button type="button" class="quiz-grade-btn is-quiet is-icon" data-qg="step" data-by="-1" aria-label="Previous Student"' +
      (v.prev ? '' : ' disabled') +
      '>' +
      ICONS.prev +
      '</button>' +
      '<button type="button" class="quiz-grade-btn" data-qg="step" data-by="1"' +
      (v.next ? '' : ' disabled') +
      '>Next Student' +
      ICONS.next +
      '</button>' +
      '</div></div>'
    );
  }

  /** Missing and Excused for a student who has not sent it, Excused and Late for one who has. @param {any} v */
  function _status(v) {
    const s = v.s;
    const sent = s.sug.tries.length > 0;
    if (sent && v.kind === 'levels') return '';
    const keys = sent ? ['EXC', 'LATE'] : ['NS', 'EXC'];
    return (
      '<div class="ldg-status grader-status quiz-grade-status" role="group" aria-label="Status">' +
      keys
        .map((k, i) => {
          const x = /** @type {any} */ (STATUSES)[k];
          const on = s.status === k;
          const locked = !G.canSetAssignmentStatus(v.m.cid, s.sid, v.m.aid, k) && !on;
          return (
            (i ? '<span class="grader-status-sep" aria-hidden="true"></span>' : '') +
            '<button type="button" class="grader-status-btn' +
            (on ? ' is-on ' + x.on : '') +
            '" data-qg="status" data-sid="' +
            esc(s.sid) +
            '" data-status="' +
            k +
            '" aria-pressed="' +
            on +
            '"' +
            (locked ? ' disabled' : '') +
            '>' +
            ICONS[x.icon] +
            x.word +
            '</button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /** The jump to the first Text answer waiting. @param {any} v */
  function _jump(v) {
    return (
      '<div class="quiz-grade-waitbar">' +
      _btn('quiz-grade-jump', 'data-qg="jump"', 'down', 'Assess Question ' + v.firstWait) +
      '</div>'
    );
  }

  /** One competency's level control: what is saved solid, the suggestion dashed. @param {any} v @param {any} c */
  function _level(v, c) {
    const s = v.s;
    const tag = v.m.tags.find((/** @type {any} */ t) => t.id === c.tagId);
    const held = c.held ? c.held.level : 0;
    const sugg = !held && c.suggested ? c.suggested.level : 0;
    let control = '';
    if (c.state === 'waiting') control = _jump(v);
    else if (c.state !== 'not_sent')
      control =
        '<div class="rsg-levels" role="group" aria-label="' +
        esc(tag.name + ' for ' + s.name) +
        '">' +
        [1, 2, 3, 4]
          .map(
            n =>
              (n > 1 ? '<span class="rsg-level-sep" aria-hidden="true"></span>' : '') +
              '<button type="button" class="rsg-level l' +
              n +
              (held === n ? ' active' : sugg === n ? ' is-suggested' : '') +
              '" data-qg="level" data-sid="' +
              esc(s.sid) +
              '" data-tag="' +
              esc(c.tagId) +
              '" data-level="' +
              n +
              '" aria-pressed="' +
              (held === n) +
              '">' +
              esc(held === n ? G.scoreLevelText(n, c.held.mod || 0) : G.scoreLevelText(n, 0)) +
              '</button>',
          )
          .join('') +
        '</div>';
    const fig =
      c.state === 'too_few' ? 'Too Few Questions' : c.state === 'level' || c.held ? outOf(c.earned, c.possible) : '';
    return (
      '<div class="quiz-grade-crit"><span class="quiz-grade-crit-name">' +
      ICONS.tag +
      esc(tag.name) +
      '</span>' +
      control +
      '<span class="quiz-grade-of">' +
      esc(fig) +
      '</span>' +
      G.QuizCardUpdate.cell(v, c) +
      '</div>'
    );
  }

  /** The one Score box of a points quiz: dashed until it is confirmed. @param {any} v */
  function _score(v) {
    const t = _total(v, v.s);
    const box = t
      ? '<span class="quiz-grade-scorebox' +
        (t.held ? '' : ' is-suggested') +
        '">' +
        esc(t.score) +
        '</span><span class="quiz-grade-of">/ ' +
        esc(t.outOf) +
        '</span><span class="quiz-grade-pct">' +
        esc(t.percent) +
        '</span>'
      : _jump(v);
    return '<span class="quiz-grade-label">Score</span>' + box;
  }

  /** Complete and Incomplete, the app's own buttons. @param {any} v */
  function _complete(v) {
    const s = v.s;
    const held = s.heldPoints;
    const mark = (/** @type {string} */ k, /** @type {string} */ word, /** @type {string} */ path) => {
      const on = held != null && held.value > 0 === (k === 'complete');
      const sugg = held == null && s.sug.complete === (k === 'complete');
      return (
        '<button type="button" class="cmp-btn cmp-' +
        k +
        (on ? ' active' : sugg ? ' is-suggested' : '') +
        '" data-qg="mark" data-sid="' +
        esc(s.sid) +
        '" data-mark="' +
        k +
        '" aria-pressed="' +
        on +
        '"><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" class="cmp-icon-bg"/><path d="' +
        path +
        '" fill="none" class="cmp-icon-mark" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        word +
        '</button>'
      );
    };
    return (
      '<span class="quiz-grade-label">Score</span><span class="ldg-seg" role="group" aria-label="Mark">' +
      mark('complete', 'Complete', 'M7.5 12.5l3 3 6-6.5') +
      mark('incomplete', 'Incomplete', 'M8.5 8.5l7 7M15.5 8.5l-7 7') +
      '</span>'
    );
  }

  /** What the teacher grades above the answers. @param {any} v */
  function _grade(v) {
    const s = v.s;
    if (s.locked || !s.sug.tries.length) return '<div class="quiz-grade-score">' + _status(v) + '</div>';
    if (v.kind === 'levels')
      return '<div class="quiz-grade-crits">' + s.cells.map((/** @type {any} */ c) => _level(v, c)).join('') + '</div>';
    return '<div class="quiz-grade-score">' + (v.kind === 'mark' ? _complete(v) : _score(v)) + _status(v) + '</div>';
  }

  /** The card's body: the bar over the list of students and the one student's grade and answers. @param {any} v */
  function panel(v) {
    if (v.view === 'question') return _bar(v) + G.QuizCardQuestion.panel(v);
    if (v.view === 'competency') return _bar(v) + G.QuizCardCompetency.panel(v);
    return (
      _bar(v) +
      '<div class="quiz-grade-split">' +
      _list(v) +
      '<section class="quiz-grade-panel" aria-labelledby="quiz-grade-title-' +
      esc(v.m.aid) +
      '">' +
      _head(v) +
      '<div class="quiz-grade-body">' +
      _grade(v) +
      G.QuizCardUpdate.student(v) +
      QuizCardGradeAnswers.list(v) +
      '</div></section></div>'
    );
  }

  return {
    panel: panel,
    kit: {
      btn: _btn,
      outOf: outOf,
      pts: pts,
      icons: ICONS,
      plural: plural,
      ptsBox: ptsBox,
      noteBox: noteBox,
      undo: undoBtn,
    },
  };
})();
