// @ts-check
/* The Quiz Creator's Ordering (docs/plans/quiz-board-build-plan.md, Stage 4, slice T4; board Types2): the items in the
   Right Order, each with Move Up, Move Down and Remove, Add Item, and Scoring, Partial Credit (the points shared among
   the right order's neighbouring pairs, shared/calc.js quizOrderRight) or All or Nothing. Saved as save_quiz takes it
   (docs/decisions/2026-12-05-quiz-type-storage.md 5): the items as choices, in the right order; the key their ids in
   that order; rules { score: steps | all }. The items are the card question's choices, so switching from Choice keeps
   their words. Once answered, an item may be moved or reworded but not added or removed (the type is locked, as a
   choice question's choices are). Part of the open question (teacher/quiz-creator-edit.js); its clicks come through
   teacher/quiz-creator-keys.js and its typing through the builder. Typed words reach the HTML only through esc. */
import { ICON16_GRIP, esc } from '../shared/html.js';
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { quizTryChoices } from '../shared/quiz-try-rules.js';

export const QuizCreatorOrder = (function () {
  'use strict';

  /** @type {{ api: any, I: any, P: any }} */
  const K = { api: null, I: {}, P: null }; // the builder's readers, the board's icons, the drawing's shared pieces

  /** The drawing's readers, icons and pieces, once. @param {{ api: any, I: any, P: any }} kit */
  const bind = kit => Object.assign(K, kit);

  const L = () => K.api.limits();
  const newItem = () => ({ id: /** @type {any} */ (window).QuizData.newId(), text: '' });
  const ids = (/** @type {any} */ q) => JSON.stringify(q.choices.map((/** @type {any} */ c) => c.id).sort());

  /* Made right for Ordering: at least two items (a choice question's choices are kept as items), Partial Credit unless
     All or Nothing was picked. */
  /** @param {any} q */
  function fresh(q) {
    const had = Array.isArray(q.choices) ? q.choices : [];
    q.choices = had.concat([newItem(), newItem()]).slice(0, Math.max(2, had.length));
    if (typeof q.steps !== 'boolean') q.steps = true;
  }

  /* From list_quiz's question: the items are its choices, already in the right order. */
  /** @param {any} q @param {any} r */
  function fromSaved(q, r) {
    q.steps = !(r.key && r.key.rules && r.key.rules.score === 'all');
    q.saved = ids(q);
  }

  /* What is wrong, beside the items. */
  /** @param {any} q @param {{ field: string, text: string }[]} list */
  function problems(q, list) {
    const say = (/** @type {string} */ text) => list.push({ field: 'items', text: text });
    const words = q.choices.map((/** @type {any} */ c) => quizTrim(c.text));
    if (words.some((/** @type {string} */ t) => !t)) say('Write each item, or remove the empty one.');
    else if (words.some((/** @type {string} */ t) => [...t].length > L().choice))
      say('An item can be up to 300 characters.');
    else if (words.some((/** @type {string} */ t, /** @type {number} */ i) => words.indexOf(t) !== i))
      say('Two items read the same. Make each one different.');
    else if (q.answered && ids(q) !== q.saved)
      say('Students have answered this question, so an item can’t be added or removed.');
  }

  /* As save_quiz takes it, into the question given, which it returns (a card question as calc.js reads it, for the
     Undo bar). */
  /** @param {any} q @param {any} into */
  function toSave(q, into) {
    into.choices = q.choices.map((/** @type {any} */ c) => ({ id: c.id, text: quizTrim(c.text) }));
    Object.assign(into.key, {
      answer: into.choices.map((/** @type {any} */ c) => c.id),
      why: null,
      rules: { score: q.steps ? 'steps' : 'all' },
    });
    return into;
  }

  /* One item: its place, its words, Move Up, Move Down and Remove, named by its place ("Move item 2 up"). */
  // html-safe: the item's words through esc
  /** @param {any} q @param {any} c @param {number} j */
  function _row(q, c, j) {
    const n = q.choices.length;
    /** @param {string} qc @param {string} name @param {string} svg @param {boolean} off */
    const icon = (qc, name, svg, off) =>
      `<button type="button" class="qz-icon" data-qc="${qc}" data-k="${q.k}" data-v="${j}" aria-label="${name}"` +
      `${off ? ' disabled' : ''}>${svg}</button>`;
    return (
      // An item keeps its id across a drawing, so Move Up and Move Down glide it (teacher/quiz-glide.js).
      `<li class="qz-ord-row"${c.id ? ` data-glide="${esc(c.id)}"` : ''}><span class="qz-blank-n" aria-hidden="true">${j + 1}</span>` +
      `<input type="text" class="qz-field" maxlength="${L().choice}" data-quiz-f="item" data-k="${q.k}" data-j="${j}" ` +
      `value="${esc(c.text)}" aria-label="Item ${j + 1}"${j === 0 ? K.P.bad(q, 'items') : ''}>` +
      icon('itemUp', 'Move item ' + (j + 1) + ' up', K.I.up, j === 0) +
      icon('itemDown', 'Move item ' + (j + 1) + ' down', K.I.down, j === n - 1) +
      icon('rmItem', 'Remove item ' + (j + 1), K.I.trash, n <= L().choicesMin || !!q.answered) +
      '</li>'
    );
  }

  /* The open Ordering, below its question. */
  // html-safe: the items through _row; fixed words
  /** @param {any} q */
  function body(q) {
    const k = q.k;
    const add =
      q.choices.length < L().choicesMax && !q.answered
        ? `<button type="button" class="qz-quiet qz-ans-add" data-qc="addItem" data-k="${k}">${K.I.plus}Add Item</button>`
        : '';
    const scoring = [
      ['steps', 'Partial Credit', q.steps],
      ['all', 'All or Nothing', !q.steps],
    ]
      .map(x => QuizCreatorEdit.seg('score', k, x[0], x[2]) + '>' + x[1] + '</button>')
      .join('');
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-o-${k}">Right Order</span>` +
      `<ol class="qz-ans-list" aria-labelledby="qz-o-${k}">` +
      q.choices.map((/** @type {any} */ c, /** @type {number} */ j) => _row(q, c, j)).join('') +
      `</ol>${add}${K.P.err(q, 'items')}</div><div class="qz-line qz-score">` +
      `<span class="qz-line-name" id="qz-sc-${k}">Scoring</span>` +
      `<div class="qz-seg qz-seg-sm" role="radiogroup" aria-labelledby="qz-sc-${k}">${scoring}</div></div>`
    );
  }

  /* A screen reader hears where a moved item landed: one live line for the page, outside what is drawn again. */
  /** @param {string} text */
  function _say(text) {
    let el = document.getElementById('qz-order-said');
    if (!el) {
      el = document.createElement('p');
      el.id = 'qz-order-said';
      el.className = 'help-sr-only';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = text;
  }

  /* A click on one of its own controls; false when it is not one. A moved item keeps the focus on the same button, or
     on the other one where it lands at an end. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    const at = '.quiz-edit[data-k="' + q.k + '"] ';
    const j = Number(v);
    const n = q.choices.length;
    if (qc === 'addItem' && n < L().choicesMax) {
      q.choices.push(newItem());
      draw(at + '[data-quiz-f="item"][data-j="' + n + '"]');
    } else if (qc === 'rmItem' && n > L().choicesMin && q.choices[j]) {
      q.choices.splice(j, 1);
      draw(at + '[data-quiz-f="item"][data-j="' + Math.max(0, j - 1) + '"]');
    } else if ((qc === 'itemUp' || qc === 'itemDown') && q.choices[j]) {
      const to = j + (qc === 'itemUp' ? -1 : 1);
      if (to < 0 || to >= n) return true;
      q.choices.splice(to, 0, q.choices.splice(j, 1)[0]);
      const off = qc === 'itemUp' ? to === 0 : to === n - 1; // the same button, now at its end
      draw(at + '[data-qc="' + (off ? (qc === 'itemUp' ? 'itemDown' : 'itemUp') : qc) + '"][data-v="' + to + '"]');
      _say((quizTrim(q.choices[to].text) || 'Item') + ' moved to ' + (to + 1) + ' of ' + n + '.');
    } else if (qc === 'score' && (v === 'steps' || v === 'all')) {
      q.steps = v === 'steps';
      draw(at + '[data-qc="score"][data-v="' + v + '"]');
    } else return qc === 'addItem' || qc === 'rmItem' || qc === 'itemUp' || qc === 'itemDown';
    return true;
  }

  /* Typing (the builder's input): an item's words are kept. */
  /** @param {any} q @param {string} f @param {string} v @param {HTMLElement} el */
  function typed(q, f, v, el) {
    const c = q.choices[Number(el.dataset.j)];
    if (f === 'item' && c) c.text = v;
  }

  /* Preview as a Student: the items mixed as a new try mixes them, each row with its grip and its two arrows. */
  // html-safe: the items through esc
  /** @param {any} q */
  function preview(q) {
    const mixed = quizTryChoices({ id: q.k, kind: 'order', choices: q.choices }, { seed: 'preview' }) || [];
    const rows = mixed
      .map(
        (/** @type {any} */ c) =>
          `<li><span class="qz-pv-grip">${ICON16_GRIP}</span><span class="qz-pv-ord-t">${esc(quizTrim(c.text) || ' ')}</span>` +
          `<span class="qz-pv-mv">${K.I.up}</span><span class="qz-pv-mv">${K.I.down}</span></li>`,
      )
      .join('');
    return '<ol class="qz-pv-ord">' + rows + '</ol>';
  }

  /** What the key is, for the Undo bar's "the key changed": the items' ids and words in order, and Scoring.
   * @param {any} q */
  function keyOf(q) {
    return [q.choices.map((/** @type {any} */ c) => [c.id, quizTrim(c.text)]), !!q.steps];
  }

  /** Something written in it. @param {any} q */
  const written = q => q.choices.some((/** @type {any} */ c) => quizTrim(c.text));

  return {
    bind: bind,
    fresh: fresh,
    fromSaved: fromSaved,
    problems: problems,
    toSave: toSave,
    body: body,
    edit: edit,
    typed: typed,
    preview: preview,
    keyOf: keyOf,
    written: written,
  };
})();

window.QuizCreatorOrder = QuizCreatorOrder; // bridge until the classic files that read it import it
