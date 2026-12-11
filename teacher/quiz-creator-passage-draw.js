// @ts-check
/* A Passage in the Quiz Creator, drawn (Quiz Answers Board, Stage 4, slice T7; board Types2), behind the quizTypes
   build switch: the passage's row with the questions under it set in below, the open passage as the board draws it
   (Title, Passage, Questions Under This Passage, Add a Question Under This Passage, Done), Add Passage beside the kinds
   in Add Question, and the passage in Preview as a Student with Hide Passage. HTML out from the builder's model and
   teacher/quiz-creator-passage.js's readers; what a press does is that file's. Text reaches the HTML only through
   esc. */
import { BuildFlags } from '../shared/build-flags.js';
import { QuizCardDraw } from './quiz-card-draw.js';
import { QuizCreator } from './quiz-creator.js';
import { QuizCreatorPassage } from './quiz-creator-passage.js';
import { esc } from '../shared/html.js';

export var QuizCreatorPassageDraw = (function () {
  'use strict';

  const TITLE_MAX = 200;
  const TEXT_MAX = 10000;
  const M = QuizCreatorPassage;

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = null; // the creator's icons
  /** @type {any} */
  let P = null; // the creator's shared pieces

  // The passage's icons, as the student's page draws them (s/quiz-passage.js).
  const BOOK = StudentQuizPassage.ICONS.book;
  const HIDE = StudentQuizPassage.ICONS.hide;

  /** @param {any} x */
  function drawBind(x) {
    api = x.api;
    I = x.I;
    P = x.P;
  }

  /* What is wrong, beside its field, once a save was tried or the passage was left. */
  /** @param {any} S @param {any} p @param {string} field */
  function _shown(S, p, field) {
    return S.tried || p.left ? M.problems(S, p).find((/** @type {any} */ x) => x.field === field) || null : null;
  }
  /** @param {any} S @param {any} p @param {string} field */
  function _err(S, p, field) {
    const x = _shown(S, p, field);
    return x ? '<p class="quiz-err" id="qz-ps-err-' + p.k + '-' + field + '">' + esc(x.text) + '</p>' : '';
  }
  /** @param {any} S @param {any} p @param {string} field */
  function _bad(S, p, field) {
    return _shown(S, p, field) ? ' aria-invalid="true" aria-describedby="qz-ps-err-' + p.k + '-' + field + '"' : '';
  }

  /** "Questions 6 to 8". @param {[any, number][]} under */
  function _span(under) {
    if (!under.length) return 'No Questions';
    const a = under[0][1] + 1;
    const b = under[under.length - 1][1] + 1;
    return a === b ? 'Question ' + a : 'Questions ' + a + ' to ' + b;
  }

  /** A closed passage: its title and the questions it holds, and its ⋯ (Move Up, Move Down, Remove Passage).
   * @param {any} S @param {any} p @param {[any, number][]} under */
  // html-safe: the title through esc
  function _row(S, p, under) {
    const bad = S.tried || p.left ? M.problems(S, p)[0] : null;
    const all = M.units(S);
    const at = all.findIndex((/** @type {any} */ u) => u.ps === p.k);
    const id = 'row:' + p.k;
    const items =
      P.mi('psUp', p.k, I.up, 'Move Up', at <= 0) +
      P.mi('psDown', p.k, I.down, 'Move Down', at < 0 || at === all.length - 1) +
      '<span class="qz-msep" role="separator"></span>' +
      P.mi('psRemove', p.k, I.trash, 'Remove Passage', false, ' is-danger');
    return (
      '<div class="qz-row"><button type="button" class="qz-row-main qz-ps-row" data-qc="psOpen" data-k="' +
      p.k +
      '" aria-label="' +
      esc('Passage: ' + M.named(p) + '. Open to edit') +
      '"><span class="qz-num">' +
      BOOK +
      '</span><span class="qz-prompt-text">' +
      esc(M.named(p)) +
      '</span>' +
      (bad
        ? '<span class="qz-row-bad quiz-row-bad">' + esc(bad.text) + '</span>'
        : '<span class="qz-comp">' + esc(_span(under)) + '</span>') +
      '</button><span class="qz-anchor"><button type="button" class="qz-icon qz-more" data-qc="menu" data-v="' +
      id +
      '" aria-label="' +
      esc('More for Passage: ' + M.named(p)) +
      '" aria-haspopup="menu" aria-expanded="' +
      (QuizCreator.ui().menu === id) +
      '">' +
      I.more +
      '</button>' +
      P.menu(id, 'Passage', items) +
      '</span></div>'
    );
  }

  /** Questions Under This Passage: each opens its own editor. @param {[any, number][]} under */
  // html-safe: each prompt and kind through esc
  function _kids(under) {
    const kinds = api.kinds();
    return under
      .map(([q, i]) => {
        const kind = kinds.find((/** @type {any} */ x) => x.kind === q.kind) || { label: '' };
        const pts = api.pts(q);
        return (
          '<li><button type="button" class="qz-ps-kid" data-qc="open" data-k="' +
          q.k +
          '"><span class="qz-num">' +
          (i + 1) +
          '</span><span class="qz-prompt-text">' +
          esc(quizTrim(q.prompt) || 'New Question') +
          '</span><span class="qz-ps-kind">' +
          esc(kind.label) +
          '</span><span class="qz-pts">' +
          esc(QuizCardDraw.plural(isFinite(pts) ? pts : 0, 'Point', 'Points')) +
          '</span></button></li>'
        );
      })
      .join('');
  }

  /** The open passage, as the board draws it. @param {any} S @param {any} p @param {[any, number][]} under */
  // html-safe: the title and the text through esc; the questions through _kids
  function _editor(S, p, under) {
    const full = S.qs.length >= api.limits().questions;
    const list = _kids(under);
    const k = p.k;
    return (
      `<div class="qz-edit quiz-edit qz-ps-edit" role="group" aria-labelledby="qz-ps-h-${k}" data-ps="${k}">` +
      `<div class="qz-edit-bar"><span class="qz-edit-label qz-ps-h" id="qz-ps-h-${k}">${BOOK}Passage</span></div>` +
      // Each box named by a label in the text's colour above it, not by grey words inside it.
      `<label class="qz-fld"><span class="qz-label">Title</span>` +
      `<input type="text" class="qz-field qz-ps-title" maxlength="${TITLE_MAX}" data-ps-f="title" data-k="${k}" ` +
      `aria-label="Passage Title" value="${esc(p.title)}"${_bad(S, p, 'title')}></label>` +
      _err(S, p, 'title') +
      `<label class="qz-fld"><span class="qz-label">Text</span>` +
      `<textarea class="qz-field qz-ps-text" maxlength="${TEXT_MAX}" data-ps-f="text" data-k="${k}" ` +
      `aria-label="Passage Text"${_bad(S, p, 'text')}>${esc(p.text)}</textarea></label>` +
      _err(S, p, 'text') +
      `<div class="qz-fld"><span class="qz-label" id="qz-ps-k-${k}">Questions Under This Passage</span>` +
      (list ? `<ul class="qz-ps-kids" aria-labelledby="qz-ps-k-${k}">${list}</ul>` : '') +
      `<button type="button" class="qz-quiet qz-ps-add" data-qc="psAdd" data-k="${k}"` +
      `${full ? ' disabled' : ''}${_bad(S, p, 'qs')}>${I.plus}Add a Question Under This Passage</button>` +
      _err(S, p, 'qs') +
      '</div><div class="qz-edit-foot">' +
      `<button type="button" class="qz-btn is-primary qz-done" data-qc="psDone" data-k="${k}">${I.check}Done</button>` +
      '</div></div>'
    );
  }

  /** One passage: its row and the questions under it, or the open passage. @param {any} S @param {any} p
   * @param {(q: any, i: number) => string} drawQ */
  function _group(S, p, drawQ) {
    const under = M.kids(S, p);
    const open = S.psOpen === p.k;
    const inner = open ? '' : under.map(([q, i]) => drawQ(q, i)).join('');
    // Showing one competency's questions: a passage none of them is under is left out.
    if (!open && under.length && !inner) return '';
    return (
      '<li class="qz-item qz-ps-item' +
      (open ? ' is-open' : '') +
      '" data-k="' +
      p.k +
      '">' +
      (open ? _editor(S, p, under) : _row(S, p, under)) +
      (inner
        ? '<ol class="qz-list qz-ps-list" aria-label="' + esc('Questions Under ' + M.named(p)) + '">' + inner + '</ol>'
        : '') +
      '</li>'
    );
  }

  /**
   * The list's items: each question as drawQ draws it, a passage's questions under its row where the first of them
   * is, and a passage with none yet at the end.
   * @param {any} S @param {(q: any, i: number) => string} drawQ
   */
  function drawList(S, drawQ) {
    /** @type {Record<string, boolean>} */
    const done = {};
    let out = '';
    S.qs.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const p = M.of(S, q.ps);
      if (!p) out += drawQ(q, i);
      else if (!done[p.k]) out += _group(S, p, drawQ);
      if (p) done[p.k] = true;
    });
    (S.passages || []).forEach((/** @type {any} */ p) => (out += done[p.k] ? '' : _group(S, p, drawQ)));
    return out;
  }

  /** Add Passage, beside the kinds in Add Question. @param {any} S */
  function addButton(S) {
    if (!BuildFlags.on('quizTypes') || !BuildFlags.on('quizCreator2')) return '';
    const full = (S.passages || []).length >= M.MAX;
    return (
      '<button type="button" class="qz-btn qz-add-btn" data-qc="psNew"' +
      (full ? ' disabled' : '') +
      '>' +
      BOOK +
      '<span>Passage</span></button>'
    );
  }

  /** In Preview as a Student, before the first question under a passage: the passage, with Hide Passage.
   * @param {any} S @param {number} i */
  // html-safe: the title and text through esc
  function pvHead(S, i) {
    const q = S.qs[i];
    const p = M.of(S, q.ps);
    if (!p || (i > 0 && S.qs[i - 1].ps === q.ps)) return '';
    const hid = !!(QuizCreator.ui().psHide || {})[p.k];
    return (
      '<li class="qz-pv-q qz-pv-ps"><div class="qz-pv-ps-h">' +
      BOOK +
      '<span>' +
      esc(M.named(p)) +
      '</span><button type="button" class="qz-quiet qz-pv-ps-btn" data-qc="psPv" data-k="' +
      p.k +
      '" aria-expanded="' +
      !hid +
      '">' +
      (hid ? I.eye + 'Show Passage' : HIDE + 'Hide Passage') +
      '</button></div>' +
      (hid ? '' : '<div class="qz-pv-ps-t">' + esc(p.text) + '</div>') +
      '</li>'
    );
  }

  return { bind: drawBind, list: drawList, addButton: addButton, pvHead: pvHead };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorPassageDraw });
