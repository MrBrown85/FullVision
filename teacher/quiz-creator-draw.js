// @ts-check
/* The Quiz Creator, redrawn (docs/plans/quiz-board-build-plan.md, Stage 2,
   slice C1; board Creator2): the Quiz card's head, its numbered questions,
   one open editor, Add Question, the Undo bar and Preview as a Student.
   Behind the quizCreator2 build switch: with it off, every drawing is
   teacher/quiz-card-draw.js's, unchanged. Evidence by Competency and Quiz
   Settings stay that file's until C2.

   HTML out from the builder's model (teacher/quiz-builder.js) and the
   creator's own state (teacher/quiz-creator.js, S.ui). No events and no
   data layer here. The hooks the builder reads (quiz-item, quiz-edit,
   quiz-prompt, quiz-row, quiz-key, quiz-choice, quiz-choice-text,
   data-quiz-f, #quiz-head, #quiz-range-) are kept, so its typing, Enter in a
   choice, validation and save work as before. Text reaches the HTML only
   through esc. */
import { QuizCardDraw } from './quiz-card-draw.js';
import { QuizCreator } from './quiz-creator.js';
import { QuizCreatorBlanks } from './quiz-creator-blanks.js';
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { QuizCreatorLevel } from './quiz-creator-level.js';
import { QuizCreatorMatch } from './quiz-creator-match.js';
import { QuizCreatorOrder } from './quiz-creator-order.js';
import { QuizCreatorPassage } from './quiz-creator-passage.js';
import { QuizCreatorPassageDraw } from './quiz-creator-passage-draw.js';
import { QuizCreatorPicture } from './quiz-creator-picture.js';
import { QuizCreatorShort } from './quiz-creator-short.js';
import { QuizCreatorSide } from './quiz-creator-side.js';
import { esc, icon16 } from '../shared/html.js';

export var QuizCreatorDraw = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let old = null; // today's drawing, teacher/quiz-card-draw.js
  /** @type {any} */
  let S = null; // the builder's model, as drawn
  /** @type {any} */
  let U = null; // the creator's own state on it

  function _on() {
    return QuizCreator.on();
  }
  /** @param {number} n @param {string} one @param {string} many */
  function _n(n, one, many) {
    return QuizCardDraw.plural(n, one, many);
  }

  /* The board's icons: 16 px line drawings, hidden from screen readers (shared/html.js icon16). */
  const _svg = icon16;
  let DOT = 'r=".9" fill="currentColor"></circle>';
  let I = {
    warn: _svg('<path d="M8 2.5 14.5 13.5h-13z"></path><path d="M8 6.8v3"></path><path d="M8 11.6v.1"></path>'),
    person: _svg('<circle cx="8" cy="5.25" r="2.75"></circle><path d="M2.5 14a5.5 5.5 0 0 1 11 0"></path>'),
    eye: _svg(
      '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"></path><circle cx="8" cy="8" r="2"></circle>',
    ),
    back: _svg('<path d="M9.5 3.5L5 8l4.5 4.5"></path>'),
    more: _svg('<circle cx="3.5" cy="8" ' + DOT + '<circle cx="8" cy="8" ' + DOT + '<circle cx="12.5" cy="8" ' + DOT),
    trash: _svg('<path d="M2 4h12"></path><path d="M5.5 4V2.5h5V4"></path><path d="M3.5 4l.8 9.5h7.4l.8-9.5"></path>'),
    copy: _svg(
      '<rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5"></rect>' +
        '<path d="M10.5 5.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h2.5"></path>',
    ),
    up: _svg('<path d="M8 13V3M4 7l4-4 4 4"></path>'),
    down: _svg('<path d="M8 3v10M4 9l4 4 4-4"></path>'),
    choice: _svg(
      '<circle cx="3.5" cy="4.5" r="1.5"></circle><circle cx="3.5" cy="11.5" r="1.5"></circle><path d="M7 4.5h7M7 11.5h7"></path>',
    ),
    true_false: _svg('<path d="M1.5 8.5l2 2 3.5-4"></path><path d="M10 5.5l4.5 4.5M14.5 5.5L10 10"></path>'),
    number: _svg('<path d="M6 2.5l-1.5 11M11.5 2.5l-1.5 11M2.5 6h11M2 10.5h11"></path>'),
    text: _svg('<path d="M2 4h12M2 8h12M2 12h7.5"></path>'),
    short: _svg('<rect x="1.5" y="5" width="13" height="6" rx="1.5"></rect><path d="M4 8h4"></path>'),
    blanks: _svg('<path d="M1.5 6h3M11.5 6h3M1.5 11h6"></path><path d="M6 6.5h4"></path>'),
    match: _svg(
      '<circle cx="3" cy="4" r="1.5"></circle><circle cx="3" cy="12" r="1.5"></circle><circle cx="13" cy="4" r="1.5"></circle>' +
        '<circle cx="13" cy="12" r="1.5"></circle><path d="M4.5 4.5l7 7M4.5 11.5l7-7"></path>',
    ),
    order: _svg('<path d="M6 3.5h8M6 8h8M6 12.5h8"></path><path d="M2 2.5v3M1.5 10.5h1.5l-1.5 2.5h1.5"></path>'),
    chev: _svg('<path d="M4.5 6.5L8 10l3.5-3.5"></path>'),
    check: _svg('<path d="M3.5 8.5l3 3 6-6.5"></path>'),
    lock: _svg(
      '<rect x="3" y="7" width="10" height="7" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"></path>',
    ),
    plus: _svg('<path d="M8 3v10M3 8h10"></path>'),
    minus: _svg('<path d="M3 8h10"></path>'),
    tag: _svg('<path d="M1.5 8.5V2.5a1 1 0 0 1 1-1h6l6 6-7 7z"></path><circle cx="5" cy="5" r="1"></circle>'),
    undo: _svg('<path d="M5.5 3L2.5 6l3 3"></path><path d="M2.5 6h7a4 4 0 0 1 0 8H7"></path>'),
  };
  /** @param {string} kind */
  function _icon(kind) {
    return /** @type {Record<string, string>} */ (I)[kind] || I.text;
  }

  /* ── Validation, beside what is wrong (as today's card) ──────────────── */

  /* What is wrong with one field, once problems show: after a save was tried, or once the question was left. */
  /** @param {any} q @param {string} field */
  function _problem(q, field) {
    return S.tried || q.left ? api.problems(q).find((/** @type {any} */ x) => x.field === field) : null;
  }
  /** @param {any} q @param {string} field */
  function _err(q, field) {
    let p = _problem(q, field);
    return p ? '<p class="quiz-err" id="quiz-err-' + q.k + '-' + field + '">' + esc(p.text) + '</p>' : '';
  }
  /** @param {any} q @param {string} field */
  function _bad(q, field) {
    if (!_problem(q, field)) return '';
    return ' aria-invalid="true" aria-describedby="quiz-err-' + q.k + '-' + field + '"';
  }

  /* ── Menus ───────────────────────────────────────────────────────────── */

  /** @param {string} id @param {string} label @param {string} items @param {string} [where] */
  function _menu(id, label, items, where) {
    if (U.menu !== id) return '';
    return '<div class="qz-menu' + (where || '') + '" role="menu" aria-label="' + esc(label) + '">' + items + '</div>';
  }
  /** @param {string} qc @param {string} k @param {string} icon @param {string} label @param {boolean} [off] @param {string} [cls] */
  function _mi(qc, k, icon, label, off, cls) {
    return (
      '<button type="button" role="menuitem" class="qz-mi' +
      (cls || '') +
      '" data-qc="' +
      qc +
      '" data-k="' +
      k +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      icon +
      '<span>' +
      esc(label) +
      '</span></button>'
    );
  }
  /** @param {string} qc @param {string} k @param {string} v @param {string} icon @param {string} label @param {boolean} on */
  function _radio(qc, k, v, icon, label, on) {
    return (
      '<button type="button" role="menuitemradio" aria-checked="' +
      on +
      '" class="qz-mi" data-qc="' +
      qc +
      '" data-k="' +
      k +
      '" data-v="' +
      esc(v) +
      '">' +
      icon +
      '<span>' +
      esc(label) +
      '</span><span class="qz-mi-check">' +
      I.check +
      '</span></button>'
    );
  }
  /* A question's ⋯ (where: 'row' or 'edit'): Copy, Move Up, Move Down, Remove. */
  /** @param {string} where @param {any} q @param {number} i */
  function _qMenu(where, q, i) {
    let id = where + ':' + q.k;
    let full = S.qs.length >= api.limits().questions;
    let items =
      _mi('copy', q.k, I.copy, 'Copy', full) +
      _mi('up', q.k, I.up, 'Move Up', QuizCreatorPassage.moveQ(S, i, -1) < 0) +
      _mi('down', q.k, I.down, 'Move Down', QuizCreatorPassage.moveQ(S, i, 1) < 0) +
      '<span class="qz-msep" role="separator"></span>' +
      _mi('remove', q.k, I.trash, 'Remove', false, ' is-danger');
    return (
      '<span class="qz-anchor"><button type="button" class="qz-icon qz-more" data-qc="menu" data-v="' +
      id +
      '" aria-label="More for Question ' +
      (i + 1) +
      '" aria-haspopup="menu" aria-expanded="' +
      (U.menu === id) +
      '">' +
      I.more +
      '</button>' +
      _menu(id, 'Question ' + (i + 1), items, where === 'edit' ? ' is-right' : '') +
      '</span>'
    );
  }

  /* ── A closed question ───────────────────────────────────────────────── */

  /** @param {string | null} id */
  function _tag(id) {
    return api.tagOn(id) ? api.tags().find((/** @type {any} */ t) => t.id === id) || null : null;
  }
  /** @param {any} q @param {number} i */
  function _row(q, i) {
    let tag = _tag(q.tag);
    let first = api.problems(q)[0];
    let pts = api.pts(q);
    let words = q.prompt.trim();
    let end = first
      ? '<span class="qz-row-bad quiz-row-bad">' + esc(first.text) + '</span>'
      : '<span class="qz-comp">' +
        esc(tag ? tag.name : 'No Competency') +
        '</span><span class="qz-pts">' +
        esc(QuizCreatorLevel.on(q) ? 'By Level' : _n(isFinite(pts) ? pts : 0, 'Point', 'Points')) +
        '</span>';
    return (
      '<div class="qz-row"><button type="button" class="qz-row-main quiz-row" data-qc="open" data-k="' +
      q.k +
      '" aria-label="' +
      esc('Question ' + (i + 1) + ': ' + (words || 'New question') + '. Open to edit') +
      '"><span class="qz-num">' +
      (i + 1) +
      '</span><span class="qz-prompt-text">' +
      esc(words || 'New Question') +
      '</span>' +
      (U.changed[q.k] ? '<span class="qz-chip is-changed">' + esc(U.changed[q.k]) + '</span>' : '') +
      end +
      '</button>' +
      _qMenu('row', q, i) +
      '</div>'
    );
  }

  /* ── Head and card ───────────────────────────────────────────────────── */

  function _headText() {
    return _n(S.qs.length, 'Question', 'Questions') + ', ' + _n(api.total(), 'Point', 'Points');
  }
  function _head() {
    let answered = S.qs.some((/** @type {any} */ q) => q.answered);
    let n = QuizCreator.answeredCount();
    let remove =
      '<button type="button" role="menuitem" class="qz-mi is-danger quiz-remove" data-quiz-act="answer" data-value="nothing">' +
      I.trash +
      '<span>Remove Quiz</span></button>';
    let more = answered
      ? ''
      : '<span class="qz-anchor"><button type="button" class="qz-icon qz-more is-head" data-qc="menu" data-v="head" ' +
        'aria-label="More for this quiz" aria-haspopup="menu" aria-expanded="' +
        (U.menu === 'head') +
        '">' +
        I.more +
        '</button>' +
        _menu('head', 'This quiz', remove, ' is-right') +
        '</span>';
    return (
      '<header class="qz-head"><h3 class="qz-title" id="qz-title">Quiz</h3><span class="qz-count" id="quiz-head">' +
      esc(_headText()) +
      '</span>' +
      (n ? '<span class="qz-chip is-live">' + I.person + esc(n + ' Answered') + '</span>' : '') +
      '<span class="qz-head-end"><button type="button" class="qz-btn qz-pv-btn" data-qc="preview" aria-pressed="' +
      !!S.preview +
      '">' +
      (S.preview ? I.back + '<span>Back to Questions</span>' : I.eye + '<span>Preview as a Student</span>') +
      '</button>' +
      more +
      '</span></header>'
    );
  }

  /* What stops a save, and a save that was refused, above the questions (as today's card). */
  function _msgs() {
    let why = api.quizProblem();
    let whyLine =
      why && (S.tried || !api.scoringOk() || api.collab() !== 'individual')
        ? '<p class="quiz-err" id="quiz-why">' + esc(why) + '</p>'
        : '';
    if (S.stale) {
      return (
        '<div class="quiz-stale"><p class="quiz-err quiz-msg" id="quiz-stale-msg">' +
        esc(S.msg) +
        '</p><span class="quiz-stale-acts">' +
        '<button type="button" class="qz-btn is-primary btn" data-quiz-act="keepMine" aria-describedby="quiz-stale-msg">' +
        I.check +
        'Keep Mine</button><button type="button" class="qz-btn btn" data-quiz-act="useOther" aria-describedby="quiz-stale-msg">' +
        I.undo +
        'Use the Other One</button></span></div>' +
        whyLine
      );
    }
    return (
      (S.msg
        ? '<p class="quiz-err quiz-msg">' + esc('Your last change to this quiz was not saved. ' + S.msg) + '</p>'
        : '') +
      (S.note ? '<p class="cm-hint quiz-note">' + esc(S.note) + '</p>' : '') +
      whyLine
    );
  }

  function _main() {
    if (S.preview) return QuizCreatorEdit.preview(S);
    let full = S.qs.length >= api.limits().questions;
    // A passage's questions under its row (teacher/quiz-creator-passage.js).
    let list = QuizCreatorPassageDraw.list(S, function (/** @type {any} */ q, /** @type {number} */ i) {
      if (!QuizCreatorSide.shown(S, U, q)) return '';
      let open = q.k === S.open;
      return (
        '<li class="qz-item quiz-item' +
        (open ? ' is-open' : '') +
        '" data-k="' +
        q.k +
        '">' +
        (open ? QuizCreatorEdit.editor(q, i) : _row(q, i)) +
        '</li>'
      );
    });
    let adds = api
      .kinds()
      .map(function (/** @type {{ kind: string, label: string }} */ k) {
        return (
          '<button type="button" class="qz-btn qz-add-btn" data-qc="add" data-v="' +
          k.kind +
          '"' +
          (full ? ' disabled' : '') +
          '>' +
          _icon(k.kind) +
          '<span>' +
          esc(k.label) +
          '</span></button>'
        );
      })
      .join('');
    return (
      QuizCreatorSide.filterLine(S, U) +
      '<ol class="qz-list" aria-label="Questions">' +
      list +
      '</ol><div class="qz-add" role="group" aria-labelledby="qz-add-h"><span class="qz-label" id="qz-add-h">Add Question</span>' +
      '<div class="qz-add-btns">' +
      adds +
      QuizCreatorPassageDraw.addButton(S) +
      '</div></div>'
    );
  }

  function _card() {
    let undo = U.undo
      ? '<div class="qz-undo" role="status"><span>' +
        esc(U.undo.text) +
        '</span><button type="button" data-qc="undo">' +
        I.undo +
        'Undo</button></div>'
      : '';
    let body = S.loading
      ? '<p class="qz-state" role="status">Reading the quiz.</p>'
      : '<div class="qz-body"><div class="qz-main">' +
        _main() +
        undo +
        '</div><aside class="quiz-side qz-side"><div id="quiz-evidence">' +
        QuizCreatorSide.evidence(S, U) +
        '</div><div id="quiz-settings">' +
        QuizCreatorSide.settings(S, U) +
        '</div></aside></div>';
    return '<section class="qz" aria-labelledby="qz-title">' + _head() + _msgs() + body + '</section>';
  }

  /** @param {() => string} fn */
  function _with(fn) {
    S = api.state();
    U = QuizCreator.ui();
    return fn();
  }

  /**
   * The drawing the builder asks for: the same four as QuizCardDraw.make's,
   * today's when the switch is off.
   * @param {any} readers
   */
  function make(readers) {
    api = readers;
    old = QuizCardDraw.make(readers);
    QuizCreator.bind(readers);
    QuizCreatorSide.bind(readers, I);
    let pieces = { err: _err, bad: _bad, tag: _tag, menu: _menu, radio: _radio, qMenu: _qMenu, mi: _mi };
    QuizCreatorEdit.bind(readers, I, pieces);
    QuizCreatorShort.bind({ api: readers, I: I, P: pieces });
    QuizCreatorBlanks.bind({ api: readers, I: I, P: pieces });
    QuizCreatorMatch.bind({ api: readers, I: I, P: pieces });
    QuizCreatorOrder.bind({ api: readers, I: I, P: pieces });
    QuizCreatorLevel.bind({ api: readers, I: I, P: pieces });
    QuizCreatorPassage.bind(readers);
    QuizCreatorPicture.bind({ api: readers, I: I });
    QuizCreatorPassageDraw.bind({ api: readers, I: I, P: pieces });
    return {
      mountInner: function () {
        if (!_on()) return old.mountInner();
        QuizCreator.prepare();
        QuizCreatorPicture.askAll(api.state());
        return _with(function () {
          return (
            (!S.picked && S.note ? '<p class="cm-hint quiz-note">' + esc(S.note) + '</p>' : '') +
            (S.picked ? _card() : '')
          );
        });
      },
      headText: function () {
        return _on() ? _with(_headText) : old.headText();
      },
      evidenceHtml: function () {
        return _on() ? _with(() => QuizCreatorSide.evidence(S, U)) : old.evidenceHtml();
      },
      /** @param {any} q */
      numberEditor: function (q) {
        return _on() ? _with(() => QuizCreatorEdit.number(q)) : old.numberEditor(q);
      },
    };
  }

  return { make: make, on: _on, icon: _icon };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorDraw });
