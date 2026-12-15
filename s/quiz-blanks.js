// @ts-check
/* A quiz's Fill in the Blanks on the student page (Quiz Answers Board, Stage 4, slice T2; board Types2): the Word
   Bank, if the teacher turned it on, and the sentence with a box in each blank, every box the same width so none
   tells the answer's length. The answer is each blank's id to its text (shared/quiz-blanks.js); an empty box is left
   out, and with every box empty there is no answer. s/quiz-model.js reads the reply through bodyFrom and kept,
   s/question-kinds.js draws through body, s/quiz-view.js reads the boxes through value. Text reaches the HTML only
   through esc. */
import { esc } from '../shared/html.js';
import { quizAnswerText } from '../shared/quiz-try-rules.js';
import { quizBlankIds, quizBlanksWords } from '../shared/quiz-blanks.js';

export const StudentQuizBlanks = (function () {
  'use strict';

  const PART_MAX = 1000;
  const WORD_MAX = 200;

  /** @param {unknown} v @param {number} max */
  const text = (v, max) => (typeof v === 'string' && v && [...v].length <= max ? v : null);

  /** The body as the `quiz` route sends it, { parts, bank }, kept only as this page draws it: text pieces and
   * { id } blanks, 1 to 20, each id once; the Word Bank's words, or none. Null when it is not one.
   * @param {any} raw @returns {{ parts: (string | { id: string })[], bank: string[] | null } | null} */
  function bodyFrom(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.parts) || raw.parts.length > 200) return null;
    /** @type {(string | { id: string })[]} */
    const parts = [];
    /** @type {string[]} */
    const ids = [];
    for (const p of raw.parts) {
      if (p && typeof p === 'object' && typeof p.id === 'string' && p.id && ids.indexOf(p.id) < 0) {
        ids.push(p.id);
        parts.push({ id: p.id });
      } else if (text(p, PART_MAX)) parts.push(/** @type {string} */ (p));
      else return null;
    }
    const bank = Array.isArray(raw.bank) ? raw.bank.map((/** @type {unknown} */ w) => text(w, WORD_MAX)) : [];
    if (!ids.length || ids.length > 20 || bank.indexOf(null) >= 0) return null;
    return { parts: parts, bank: bank.length ? /** @type {string[]} */ (bank) : null };
  }

  /** An answer this question can hold: its blanks' texts (strings of at most 200), at least one with words in it.
   * @param {any} q @param {unknown} v @returns {Record<string, string> | undefined} */
  function kept(q, v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const said = /** @type {Record<string, unknown>} */ (v);
    /** @type {Record<string, string>} */
    const out = {};
    quizBlankIds(q.body).forEach(id => {
      const t = text(said[id], WORD_MAX);
      if (t !== null) out[id] = t;
    });
    return Object.keys(out).some(id => quizAnswerText(out[id])) ? out : undefined;
  }

  /** The key's answer (each blank's accepted answers) or one the teacher counted as right (each blank's text), or
   * undefined. @param {any} q @param {unknown} v @returns {Record<string, string | string[]> | undefined} */
  function keyKept(q, v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
    const said = /** @type {Record<string, unknown>} */ (v);
    /** @type {Record<string, string | string[]>} */
    const out = {};
    quizBlankIds(q.body).forEach(id => {
      const w = said[id];
      if (typeof w === 'string' && quizAnswerText(w)) out[id] = w;
      else if (Array.isArray(w) && w.length && w.every(x => typeof x === 'string')) out[id] = w;
    });
    return Object.keys(out).length ? out : undefined;
  }

  /** The words for a blanks answer or key that is shown, not drawn: blank by blank, or nothing.
   * @param {any} q @param {unknown} a */
  function describe(q, a) {
    return kept(q, a) || keyKept(q, a) ? quizBlanksWords(q.body, a) : '';
  }

  /* The question: its prompt, the Word Bank and the sentence, a box in each blank named by its number and the words
     before it ("Blank 2 of 2, after “happens in the”"). */
  // html-safe: the prompt, the sentence, the words and the answers through esc
  /** @param {any} q @param {unknown} v */
  function body(q, v) {
    const said = kept(q, v) || {};
    const ids = quizBlankIds(q.body);
    const pid = 'q-' + q.id + '-p';
    let before = '';
    const sentence = q.body.parts
      .map((/** @type {any} */ p) => {
        if (typeof p === 'string') {
          before += p;
          return esc(p);
        }
        const words = before.trim().split(/\s+/).slice(-3).join(' ');
        before = '';
        const n = ids.indexOf(p.id) + 1;
        const name = 'Blank ' + n + ' of ' + ids.length + (words ? ', after “' + words + '”' : '');
        return (
          `<input class="sp-quiz-gap" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" ` +
          `spellcheck="false" maxlength="${WORD_MAX}" data-q="${esc(q.id)}" data-kind="blanks" data-b="${esc(p.id)}" ` +
          `aria-label="${esc(name)}" value="${esc(said[p.id] || '')}">`
        );
      })
      .join('');
    const bank = q.body.bank
      ? `<ul class="sp-quiz-bank" aria-label="Word Bank">${q.body.bank.map((/** @type {string} */ w) => '<li>' + esc(w) + '</li>').join('')}</ul>`
      : '';
    return (
      `<div class="sp-q" id="${esc(pid)}">${esc(q.prompt || '')}</div>${bank}` +
      `<p class="sp-quiz-sent" role="group" aria-labelledby="${esc(pid)}">${sentence}</p>`
    );
  }

  /** The answer the question's boxes make now, or null when they are all empty. @param {any} q @param {Element} el */
  function value(q, el) {
    const card = el.closest('[data-qbox]') || el.parentElement;
    /** @type {Record<string, string>} */
    const out = {};
    (card ? Array.from(card.querySelectorAll('input[data-kind="blanks"]')) : [el]).forEach(box => {
      const b = /** @type {HTMLInputElement} */ (box);
      const t = quizAnswerText(b.value);
      if (b.getAttribute('data-q') === q.id && t) out[b.getAttribute('data-b') || ''] = t;
    });
    return kept(q, out) || null;
  }

  /* Demo Mode's sample quiz asks this last when the quizTypes switch is on (s/quiz.js): the question as the `quiz`
     route sends it, its key, and the answer its returned try holds, one blank right of two. */
  const SAMPLE = {
    question: {
      id: 'dq7',
      kind: 'blanks',
      prompt: 'Fill in the blanks.',
      points: 2,
      multiple: false,
      choices: null,
      body: {
        parts: [
          'Plants make their own food through ',
          { id: 'dq7-a' },
          ', which happens in the ',
          { id: 'dq7-b' },
          '.',
        ],
        bank: ['chloroplasts', 'photosynthesis'],
      },
    },
    key: {
      answer: { 'dq7-a': ['photosynthesis'], 'dq7-b': ['chloroplasts', 'chloroplast'] },
      tolerance: null,
      why: null,
    },
    answer: { 'dq7-a': 'photosynthesis', 'dq7-b': 'nucleus' },
  };

  return {
    SAMPLE: SAMPLE,
    bodyFrom: bodyFrom,
    kept: kept,
    keyKept: keyKept,
    describe: describe,
    body: body,
    value: value,
  };
})();

window.StudentQuizBlanks = StudentQuizBlanks; // bridge until the classic files that read it import it
