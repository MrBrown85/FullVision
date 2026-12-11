// @ts-check
/* A quiz's Matching on the student page (Quiz Answers Board, Stage 4, slice T3; board Types2): each item with a
   drop-down of the matches, in the order the student's try shows them (the server mixes them once, when the try
   starts). Unless the teacher turned on Matches Can Repeat, a match picked for one item leaves the item that had it,
   which goes back to Choose and says so under it, to the eye and to a screen reader ("Its match went to Nucleus.
   Choose again."). The answer is each item's id to its match's id (shared/quiz-match.js); an item left on
   Choose is left out, and with every item on Choose there is no answer. s/quiz-model.js reads the reply through
   bodyFrom and kept, s/question-kinds.js draws through body, s/quiz-view.js reads the drop-downs through value. Text
   reaches the HTML only through esc. */
import { esc } from '../shared/html.js';
import { quizMatchWords } from '../shared/quiz-match.js';
import { quizTryChoices } from '../shared/quiz-try-rules.js';

export const StudentQuizMatch = (function () {
  'use strict';

  const TEXT_MAX = 300;

  /** The body as the `quiz` route sends it, { items, reuse }, kept only as this page draws it: 2 to 20 items, each
   * { id, text } with its id once. Null when it is not one.
   * @param {any} raw @returns {{ items: { id: string, text: string }[], reuse: boolean } | null} */
  function bodyFrom(raw) {
    const list = raw && typeof raw === 'object' && Array.isArray(raw.items) ? raw.items : [];
    /** @type {string[]} */
    const ids = [];
    const items = list.map((/** @type {any} */ x) => {
      const ok = x && typeof x.id === 'string' && x.id && ids.indexOf(x.id) < 0 && typeof x.text === 'string';
      if (!ok || !x.text.trim() || [...x.text].length > TEXT_MAX) return null;
      ids.push(x.id);
      return { id: x.id, text: x.text };
    });
    if (items.length < 2 || items.length > 20 || items.indexOf(null) >= 0) return null;
    return { items: /** @type {{ id: string, text: string }[]} */ (items), reuse: raw.reuse === true };
  }

  /** Each item's match that this question has, at least one. @param {any} q @param {unknown} v
   * @returns {Record<string, string> | undefined} */
  function kept(q, v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const said = /** @type {Record<string, unknown>} */ (v);
    const matches = (q.choices || []).map((/** @type {any} */ c) => c.id);
    /** @type {Record<string, string>} */
    const out = {};
    q.body.items.forEach((/** @type {any} */ x) => {
      if (matches.indexOf(said[x.id]) >= 0) out[x.id] = /** @type {string} */ (said[x.id]);
    });
    return Object.keys(out).length ? out : undefined;
  }

  /** The words for a matching answer, or the key's, shown rather than drawn: item by item, or nothing.
   * @param {any} q @param {unknown} a */
  function describe(q, a) {
    return kept(q, a) ? quizMatchWords(q, a) : '';
  }

  /* The question: its prompt, then each item with its drop-down, named by the item ("Nucleus"). */
  // html-safe: the prompt, the items and the matches through esc
  /** @param {any} q @param {unknown} v */
  function body(q, v) {
    const said = kept(q, v) || {};
    const pid = 'q-' + q.id + '-p';
    const rows = q.body.items
      .map((/** @type {any} */ x, /** @type {number} */ i) => {
        const id = 'q-' + q.id + '-m' + i;
        const opts = (q.choices || [])
          .map(
            (/** @type {any} */ c) =>
              `<option value="${esc(c.id)}"${said[x.id] === c.id ? ' selected' : ''}>${esc(c.text)}</option>`,
          )
          .join('');
        return (
          `<li class="sp-quiz-pair"><label class="sp-quiz-pair-item" for="${esc(id)}">${esc(x.text)}</label>` +
          `<select class="sp-input sp-quiz-pick" id="${esc(id)}" data-q="${esc(q.id)}" data-kind="match" ` +
          `data-i="${esc(x.id)}" aria-describedby="${esc(id)}-n"><option value=""${said[x.id] ? '' : ' selected'}>` +
          `Choose</option>${opts}</select><p class="sp-quiz-lost" id="${esc(id)}-n" role="status"></p></li>`
        );
      })
      .join('');
    return `<div class="sp-q" id="${esc(pid)}">${esc(q.prompt || '')}</div><ul class="sp-quiz-pairs" aria-labelledby="${esc(pid)}">${rows}</ul>`;
  }

  /** The line under an item's drop-down: why it went back to Choose, or nothing. @param {Element} s @param {string} words */
  const lost = (s, words) => {
    const line = s.ownerDocument && s.ownerDocument.getElementById(s.id + '-n');
    if (line && line.textContent !== words) line.textContent = words;
  };

  /** The answer the question's drop-downs make now, or null when every one is on Choose. Unless matches can repeat,
   * the match just picked leaves any other item that had it first, and that item says where it went.
   * @param {any} q @param {Element} el */
  function value(q, el) {
    const card = el.closest('[data-qbox]') || el.parentElement;
    const all = /** @type {HTMLSelectElement[]} */ (
      card ? Array.from(card.querySelectorAll('select[data-kind="match"]')) : [el]
    ).filter(s => s.getAttribute('data-q') === q.id);
    const now = /** @type {HTMLSelectElement} */ (el).value;
    const item = (q.body.items.find((/** @type {any} */ x) => x.id === el.getAttribute('data-i')) || {}).text || '';
    lost(el, '');
    if (!q.body.reuse && now)
      all.forEach(s => {
        if (s === el || s.value !== now) return;
        s.value = '';
        lost(s, 'Its match went to ' + item + '. Choose again.');
      });
    /** @type {Record<string, string>} */
    const out = {};
    all.forEach(s => s.value && (out[s.getAttribute('data-i') || ''] = s.value));
    return kept(q, out) || null;
  }

  /* Demo Mode's sample quiz asks this last when the quizTypes switch is on (s/quiz.js): the question as the `quiz`
     route sends it, its matches mixed as a try mixes them (shared/quiz-try-rules.js), its key, and the answer its
     returned try holds, three of four right. */
  const ITEMS = ['Nucleus', 'Mitochondria', 'Cell membrane', 'Chloroplast'];
  const MATCHES = [
    'Holds the cell’s instructions',
    'Releases energy from food',
    'Controls what enters and leaves',
    'Makes food from light',
    'Stores water for the whole plant',
  ];
  const matches = MATCHES.map((t, i) => ({ id: 'dq8-m' + (i + 1), text: t }));
  const SAMPLE = {
    question: {
      id: 'dq8',
      kind: 'match',
      prompt: 'Match each part of the cell to its job.',
      points: 2,
      multiple: false,
      choices: quizTryChoices({ id: 'dq8', kind: 'match', choices: matches }, { seed: 'demo-try' }),
      body: { items: ITEMS.map((t, i) => ({ id: 'dq8-i' + (i + 1), text: t })), reuse: false },
    },
    key: {
      answer: { 'dq8-i1': 'dq8-m1', 'dq8-i2': 'dq8-m2', 'dq8-i3': 'dq8-m3', 'dq8-i4': 'dq8-m4' },
      tolerance: null,
      why: null,
    },
    answer: { 'dq8-i1': 'dq8-m1', 'dq8-i2': 'dq8-m2', 'dq8-i3': 'dq8-m3', 'dq8-i4': 'dq8-m5' },
  };

  return { SAMPLE: SAMPLE, bodyFrom: bodyFrom, kept: kept, describe: describe, body: body, value: value };
})();

window.StudentQuizMatch = StudentQuizMatch; // bridge until the classic files that read it import it
