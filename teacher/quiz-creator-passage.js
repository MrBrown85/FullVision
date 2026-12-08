// @ts-check
/* A Passage in the Quiz Creator (Quiz Answers Board, Stage 4, slice T7; board Types2), behind the quizTypes build
   switch: a title and a text, and the questions under it. The builder's model (teacher/quiz-builder.js) keeps the
   passages in S.passages, each { k, id, title, text, left }, and a question under one names it in q.ps; the questions
   under a passage stay together in S.qs, where the first of them is. A passage scores nothing and is not numbered.

   Here: reading a saved quiz's passages and saving them (save_quiz's `passages` and each question's passage_id,
   shared/data-quiz-passages.js), what stops a save, Move Up and Move Down that keep a passage's questions together,
   and the drawing: the passage's row with its questions under it, the open passage (Title, Passage, Questions Under
   This Passage, Add a Question Under This Passage, Done), Add Passage, and the passage in Preview as a Student with
   Hide Passage. One editor is open at a time: a passage (S.psOpen) or a question (S.open). Text reaches the HTML only
   through esc. */
var QuizCreatorPassage = (function () {
  'use strict';

  const MAX = 50;
  const TITLE_MAX = 200;
  const TEXT_MAX = 10000;

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = null; // the creator's icons
  /** @type {any} */
  let P = null; // the creator's shared pieces

  /** @param {string} d */
  const svg = d =>
    '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    d +
    '</svg>';
  const BOOK = svg(
    '<path d="M8 4c-1.5-1.2-3.5-1.5-6.5-1.5v10c3 0 5 .3 6.5 1.5 1.5-1.2 3.5-1.5 6.5-1.5v-10c-3 0-5 .3-6.5 1.5z"></path><path d="M8 4v10"></path>',
  );
  const HIDE = svg(
    '<path d="M1.5 8S4 3.5 8 3.5c1.2 0 2.3.4 3.2.9M14.5 8S12 12.5 8 12.5c-1.2 0-2.3-.4-3.2-.9"></path><path d="M2.5 13.5l11-11"></path>',
  );

  /** @param {any} x */
  function bind(x) {
    api = x.api;
    I = x.I;
    P = x.P;
  }
  function on() {
    return BuildFlags.on('quizTypes') && BuildFlags.on('quizCreator2');
  }
  /** @param {any} S @param {string | null} k */
  const of = (S, k) => (k && (S.passages || []).find((/** @type {any} */ p) => p.k === k)) || null;
  /** The questions under a passage, each with its place. @param {any} S @param {any} p @returns {[any, number][]} */
  const kids = (S, p) =>
    S.qs
      .map((/** @type {any} */ q, /** @type {number} */ i) => [q, i])
      .filter((/** @type {any} */ x) => x[0].ps === p.k);
  /** @param {any} p */
  const named = p => quizTrim(p.title) || 'New Passage';

  /* ── Read and saved ──────────────────────────────────────────────────── */

  /**
   * A saved quiz's passages into the model, and each question's passage_id into q.ps; a passage's questions together,
   * where the first of them is.
   * @param {any} S @param {any} reply list_quiz's shape @param {any[]} qs the card's questions @param {any[]} rows the
   *   saved ones, in the same order @returns {{ passages: any[], qs: any[] }}
   */
  function fromReply(S, reply, qs, rows) {
    /** @type {Record<string, string>} */
    const ks = {};
    const passages = ((reply && reply.passages) || []).map((/** @type {any} */ p) => {
      S.seq += 1;
      ks[p.id] = 'p' + S.seq;
      return { k: ks[p.id], id: p.id, title: p.title || '', text: p.text || '', left: false };
    });
    qs.forEach((q, i) => (q.ps = (rows[i] && ks[rows[i].passage_id]) || null));
    return {
      passages: passages,
      qs: quizKeepPassages(qs.map(q => ({ q: q, passage: q.ps ? { id: q.ps } : null }))).map(x => x.q),
    };
  }

  /** What Cancel and Save compare. @param {any} S */
  function state(S) {
    return (S.passages || []).map((/** @type {any} */ p) => [p.k, p.id, p.title, p.text]);
  }

  /** save_quiz's passages, and each question's passage_id; none when the quiz has none. @param {any} S @param {any} out */
  function toPayload(S, out) {
    if (!(S.passages || []).length) return out;
    out.passages = S.passages.map((/** @type {any} */ p) => ({
      id: p.id,
      title: quizTrim(p.title),
      text: quizTrim(p.text),
    }));
    S.qs.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const p = of(S, q.ps);
      if (p) out.questions[i].passage_id = p.id;
    });
    return out;
  }

  /** What is wrong with a passage, beside its field. @param {any} S @param {any} p @returns {{ field: string, text: string }[]} */
  function problems(S, p) {
    const out = [];
    if (!quizTrim(p.title)) out.push({ field: 'title', text: 'Write the passage’s title.' });
    if (!quizTrim(p.text)) out.push({ field: 'text', text: 'Write or paste the passage.' });
    if (!kids(S, p).length) out.push({ field: 'qs', text: 'Add a question under this passage.' });
    return out;
  }
  /** The sentence above the questions while a passage is not finished, or ''. @param {any} S */
  function problem(S) {
    return (S.passages || []).some((/** @type {any} */ p) => problems(S, p).length)
      ? 'Finish each passage: its title, the passage, and a question under it.'
      : '';
  }
  /** @param {any} S @param {any} p @param {string} field */
  function _shown(S, p, field) {
    return S.tried || p.left ? problems(S, p).find(x => x.field === field) || null : null;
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

  /* ── Moving: a passage's questions stay together ─────────────────────── */

  /** The list as it reads: each question under no passage on its own, each passage's questions as one.
   * @param {any} S @returns {{ ps: string | null, at: number[] }[]} */
  function _units(S) {
    /** @type {{ ps: string | null, at: number[] }[]} */
    const out = [];
    S.qs.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const last = out[out.length - 1];
      if (q.ps && last && last.ps === q.ps) last.at.push(i);
      else out.push({ ps: q.ps || null, at: [i] });
    });
    return out;
  }
  /** @param {any} S @param {{ at: number[] }[]} units */
  function _lay(S, units) {
    S.qs = units.flatMap(u => u.at.map(i => S.qs[i]));
  }
  /**
   * Where Move Up (d -1) or Move Down (d 1) takes the question at i, or -1: under a passage, among that passage's
   * questions; under none, past the next question or the whole of the next passage. With `go`, it moves.
   * @param {any} S @param {number} i @param {number} d @param {boolean} [go] */
  function moveQ(S, i, d, go) {
    const q = S.qs[i];
    if (!q) return -1;
    if (q.ps) {
      const j = i + d;
      if (!S.qs[j] || S.qs[j].ps !== q.ps) return -1;
      if (go) S.qs.splice(j, 0, S.qs.splice(i, 1)[0]);
      return j;
    }
    return _moveUnit(
      S,
      _units(S).findIndex(u => u.at[0] === i),
      d,
      go,
      q,
    );
  }
  /** @param {any} S @param {number} at @param {number} d @param {boolean | undefined} go @param {any} q */
  function _moveUnit(S, at, d, go, q) {
    const units = _units(S);
    const to = at + d;
    if (at < 0 || to < 0 || to >= units.length) return -1;
    if (!go) return to;
    units.splice(to, 0, units.splice(at, 1)[0]);
    _lay(S, units);
    return S.qs.indexOf(q);
  }

  /* ── Drawing ─────────────────────────────────────────────────────────── */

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
    const U = QuizCreator.ui();
    const bad = S.tried || p.left ? problems(S, p)[0] : null;
    const at = _units(S).findIndex(u => u.ps === p.k);
    const units = _units(S).length;
    const id = 'row:' + p.k;
    const items =
      P.mi('psUp', p.k, I.up, 'Move Up', at <= 0) +
      P.mi('psDown', p.k, I.down, 'Move Down', at < 0 || at === units - 1) +
      '<span class="qz-msep" role="separator"></span>' +
      P.mi('psRemove', p.k, I.trash, 'Remove Passage', false, ' is-danger');
    return (
      '<div class="qz-row"><button type="button" class="qz-row-main qz-ps-row" data-qc="psOpen" data-k="' +
      p.k +
      '" aria-label="' +
      esc('Passage: ' + named(p) + '. Open to edit') +
      '"><span class="qz-num">' +
      BOOK +
      '</span><span class="qz-prompt-text">' +
      esc(named(p)) +
      '</span>' +
      (bad
        ? '<span class="qz-row-bad quiz-row-bad">' + esc(bad.text) + '</span>'
        : '<span class="qz-comp">' + esc(_span(under)) + '</span>') +
      '</button><span class="qz-anchor"><button type="button" class="qz-icon qz-more" data-qc="menu" data-v="' +
      id +
      '" aria-label="' +
      esc('More for Passage: ' + named(p)) +
      '" aria-haspopup="menu" aria-expanded="' +
      (U.menu === id) +
      '">' +
      I.more +
      '</button>' +
      P.menu(id, 'Passage', items) +
      '</span></div>'
    );
  }

  /** The open passage, as the board draws it. @param {any} S @param {any} p @param {[any, number][]} under */
  // html-safe: the title, the text and each question's prompt through esc
  function _editor(S, p, under) {
    const full = S.qs.length >= api.limits().questions;
    const kinds = api.kinds();
    const list = under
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
    return (
      '<div class="qz-edit quiz-edit qz-ps-edit" role="group" aria-labelledby="qz-ps-h-' +
      p.k +
      '" data-ps="' +
      p.k +
      '"><div class="qz-edit-bar"><span class="qz-edit-label qz-ps-h" id="qz-ps-h-' +
      p.k +
      '">' +
      BOOK +
      'Passage</span></div><input type="text" class="qz-field qz-ps-title" maxlength="' +
      TITLE_MAX +
      '" data-ps-f="title" data-k="' +
      p.k +
      '" aria-label="Passage Title" placeholder="Title" value="' +
      esc(p.title) +
      '"' +
      _bad(S, p, 'title') +
      '>' +
      _err(S, p, 'title') +
      '<textarea class="qz-field qz-ps-text" maxlength="' +
      TEXT_MAX +
      '" data-ps-f="text" data-k="' +
      p.k +
      '" aria-label="Passage" placeholder="Passage"' +
      _bad(S, p, 'text') +
      '>' +
      esc(p.text) +
      '</textarea>' +
      _err(S, p, 'text') +
      '<div class="qz-fld"><span class="qz-label" id="qz-ps-k-' +
      p.k +
      '">Questions Under This Passage</span>' +
      (list ? '<ul class="qz-ps-kids" aria-labelledby="qz-ps-k-' + p.k + '">' + list + '</ul>' : '') +
      '<button type="button" class="qz-quiet qz-ps-add" data-qc="psAdd" data-k="' +
      p.k +
      '"' +
      (full ? ' disabled' : '') +
      _bad(S, p, 'qs') +
      '>' +
      I.plus +
      'Add a Question Under This Passage</button>' +
      _err(S, p, 'qs') +
      '</div><div class="qz-edit-foot"><button type="button" class="qz-btn is-primary qz-done" data-qc="psDone" data-k="' +
      p.k +
      '">' +
      I.check +
      'Done</button></div></div>'
    );
  }

  /** One passage: its row and the questions under it, or the open passage. @param {any} S @param {any} p
   * @param {(q: any, i: number) => string} drawQ */
  function _group(S, p, drawQ) {
    const under = kids(S, p);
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
        ? '<ol class="qz-list qz-ps-list" aria-label="' + esc('Questions Under ' + named(p)) + '">' + inner + '</ol>'
        : '') +
      '</li>'
    );
  }

  /**
   * The list's items: each question as drawQ draws it, a passage's questions under its row where the first of them
   * is, and a passage with none yet at the end.
   * @param {any} S @param {(q: any, i: number) => string} drawQ
   */
  function list(S, drawQ) {
    /** @type {Record<string, boolean>} */
    const done = {};
    let out = '';
    S.qs.forEach((/** @type {any} */ q, /** @type {number} */ i) => {
      const p = of(S, q.ps);
      if (!p) out += drawQ(q, i);
      else if (!done[p.k]) out += _group(S, p, drawQ);
      if (p) done[p.k] = true;
    });
    (S.passages || []).forEach((/** @type {any} */ p) => (out += done[p.k] ? '' : _group(S, p, drawQ)));
    return out;
  }

  /** Add Passage, beside the kinds in Add Question. @param {any} S */
  function addButton(S) {
    if (!on()) return '';
    const full = (S.passages || []).length >= MAX;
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
    const p = of(S, q.ps);
    if (!p || (i > 0 && S.qs[i - 1].ps === q.ps)) return '';
    const hid = !!(QuizCreator.ui().psHide || {})[p.k];
    return (
      '<li class="qz-pv-q qz-pv-ps"><div class="qz-pv-ps-h">' +
      BOOK +
      '<span>' +
      esc(named(p)) +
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

  /* ── Acting ──────────────────────────────────────────────────────────── */

  /** The open passage closes; its problems show from now on. @param {any} S */
  function close(S) {
    const p = of(S, S.psOpen);
    if (p) p.left = true;
    S.psOpen = null;
  }

  /** A press on a passage's control (data-qc starting ps). @param {string} qc @param {string} k @param {any} C the creator */
  function act(qc, k, C) {
    const S = C.state();
    const U = C.ui();
    if (qc === 'psNew') {
      if ((S.passages || []).length >= MAX) return C.draw();
      C.commit();
      close(S);
      S.seq += 1;
      const p = { k: 'p' + S.seq, id: /** @type {any} */ (window).QuizData.newId(), title: '', text: '', left: false };
      S.passages = (S.passages || []).concat([p]);
      S.psOpen = p.k;
      Object.assign(U, { undo: null, ev: '' });
      return C.draw('.qz-ps-edit[data-ps="' + p.k + '"] .qz-ps-title');
    }
    const p = of(S, k);
    if (!p) return;
    if (qc === 'psPv') {
      U.psHide = Object.assign({}, U.psHide, { [k]: !(U.psHide || {})[k] });
      return C.draw('[data-qc="psPv"][data-k="' + k + '"]');
    }
    C.commit();
    if (qc === 'psOpen') {
      close(S);
      S.psOpen = k;
      U.undo = null;
      return C.draw('.qz-ps-edit[data-ps="' + k + '"] .qz-ps-title');
    }
    if (qc === 'psDone') {
      close(S);
      return C.draw('.qz-ps-row[data-k="' + k + '"]');
    }
    if (qc === 'psAdd') return _addUnder(S, p, C);
    const prev = { qs: structuredClone(S.qs), ps: structuredClone(S.passages) };
    if (qc === 'psUp' || qc === 'psDown') {
      const d = qc === 'psUp' ? -1 : 1;
      const at = _units(S).findIndex(u => u.ps === k);
      if (_moveUnit(S, at, d, true, (kids(S, p)[0] || [])[0]) < 0) return C.draw();
      U.undo = Object.assign(prev, { text: 'Passage moved ' + (d < 0 ? 'up.' : 'down.'), k: '' });
      return C.draw('.qz-item[data-k="' + k + '"] .qz-more');
    }
    if (qc === 'psRemove') {
      // Its questions stay, under no passage.
      S.qs.forEach((/** @type {any} */ q) => q.ps === k && (q.ps = null));
      S.passages = S.passages.filter((/** @type {any} */ x) => x !== p);
      if (S.psOpen === k) S.psOpen = null;
      U.undo = Object.assign(prev, { text: 'Passage removed. Its questions stay.', k: '' });
      return C.draw('.qz-undo button');
    }
  }

  /** Add a Question Under This Passage: a new question after the last under it, open. @param {any} S @param {any} p
   * @param {any} C */
  function _addUnder(S, p, C) {
    if (S.qs.length >= api.limits().questions) return C.draw();
    close(S);
    const q = api.newQ();
    q.ps = p.k;
    const under = kids(S, p);
    S.qs.splice(under.length ? under[under.length - 1][1] + 1 : S.qs.length, 0, q);
    S.open = q.k;
    C.ui().undo = null;
    return C.draw('.quiz-edit[data-k="' + q.k + '"] .quiz-prompt');
  }

  /* Typing in the open passage: kept as typed (trimmed when saved). */
  /** @type {Document | null} */
  let wired = null;
  function wire() {
    if (wired === document) return;
    wired = document;
    document.addEventListener('input', e => {
      const t = /** @type {HTMLInputElement} */ (e.target);
      const f = t && t.dataset && t.dataset.psF;
      const S = api && api.state();
      const p = f && S ? of(S, t.dataset.k || '') : null;
      if (p && (f === 'title' || f === 'text')) p[f] = t.value;
    });
  }

  return {
    bind: bind,
    wire: wire,
    fromReply: fromReply,
    state: state,
    toPayload: toPayload,
    problem: problem,
    moveQ: moveQ,
    list: list,
    addButton: addButton,
    pvHead: pvHead,
    close: close,
    act: act,
  };
})();
