// @ts-check
/* The Quiz Creator's Fill in the Blanks (docs/plans/quiz-board-build-plan.md, Stage 4, slice T2; board Types2): the
   Sentence with each blank's answer in brackets, Make a Blank (brackets round the word selected or under the cursor),
   each blank's Also Accept (more answers, split at commas), the share of the points each blank earns, the Spelling row
   (Short Answer's, teacher/quiz-creator-short.js) and the Word Bank switch. Saved as save_quiz takes it
   (docs/decisions/2026-12-05-quiz-type-storage.md 3): body { parts, bank }, the key each blank's id to its answers,
   rules the three Spelling switches. A blank keeps its id while the sentence is edited, matched by its word, then by
   its place. Part of the open question (teacher/quiz-creator-edit.js); its clicks come through
   teacher/quiz-creator-keys.js and its typing through the builder. Typed words reach the HTML only through esc. */
import { QuizCreatorShort } from './quiz-creator-short.js';
import { esc } from '../shared/html.js';
import { quizBlankIds } from '../shared/quiz-blanks.js';

export const QuizCreatorBlanks = (function () {
  'use strict';

  /** @type {{ api: any, I: any, P: any }} */
  let K = { api: null, I: {}, P: null }; // the builder's readers, the board's icons, the drawing's shared pieces

  const PART_MAX = 1000;
  const SENTENCE_MAX = 4000;
  const ALSO_MAX = 300;
  const BRACKETS = /\[([^\]]*)\]/g;
  const WORD = /[\p{L}\p{N}'’-]/u;

  /** @param {{ api: any, I: any, P: any }} kit */
  function bind(kit) {
    K = kit;
  }

  /** The sentence in pieces: text, and each blank's word with its place. @param {string} s
   * @returns {{ text?: string, word?: string, i?: number }[]} */
  function _pieces(s) {
    /** @type {{ text?: string, word?: string, i?: number }[]} */
    const out = [];
    let at = 0;
    let n = 0;
    String(s).replace(BRACKETS, (m, w, where) => {
      if (where > at) out.push({ text: s.slice(at, where) });
      out.push({ word: w, i: n++ });
      at = where + m.length;
      return m;
    });
    if (at < s.length) out.push({ text: s.slice(at) });
    return out;
  }
  /** Each blank's word, trimmed. @param {any} q @returns {string[]} */
  const _words = q => _pieces(q.sentence).flatMap(p => (p.word === undefined ? [] : [quizTrim(p.word)]));

  /** A blank's answers: its word, then Also Accept split at commas, each trimmed and once. @param {any} q @param {number} i */
  function _accepts(q, i) {
    const all = [_words(q)[i]].concat(String(q.alts[i] || '').split(',')).map(quizTrim);
    return all.filter((a, j) => a && all.indexOf(a) === j);
  }

  /* A new one: no sentence yet, Spelling as Short Answer's first, no Word Bank. */
  /** @param {any} q */
  function fresh(q) {
    Object.assign(q, { sentence: '', alts: [], ids: [], bank: false });
    q.rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
  }

  /* From list_quiz's question: the sentence with each blank's first answer in brackets, the rest as Also Accept. */
  /** @param {any} q @param {any} r */
  function fromSaved(q, r) {
    const key = (r.key && r.key.answer) || {};
    const body = r.body || {};
    q.ids = quizBlankIds(body);
    q.saved = q.ids.length;
    q.sentence = (body.parts || [])
      .map((/** @type {any} */ p) => (typeof p === 'string' ? p : '[' + ((key[p.id] || [])[0] || '') + ']'))
      .join('');
    q.alts = q.ids.map((/** @type {string} */ id) => (key[id] || []).slice(1).join(', '));
    q.bank = Array.isArray(body.bank);
    const rules = (r.key && r.key.rules) || {};
    q.rules = {
      ignore_caps: !!rules.ignore_caps,
      ignore_spaces: !!rules.ignore_spaces,
      ignore_accents: !!rules.ignore_accents,
    };
  }

  /* The sentence changed: each blank keeps its id and Also Accept, found by its word, then by its place among those
     left; a new blank gets a new id. */
  /** @param {any} q @param {string} sentence */
  function _resentence(q, sentence) {
    const was = _words(q);
    q.sentence = sentence;
    const now = _words(q);
    const taken = was.map(() => false);
    const from = now.map(w => {
      const j = was.findIndex((x, j) => !taken[j] && x === w);
      if (j >= 0) taken[j] = true;
      return j;
    });
    const ids = /** @type {string[]} */ ([]);
    const alts = /** @type {string[]} */ ([]);
    from.forEach((j, i) => {
      if (j < 0) j = taken.indexOf(false);
      if (j >= 0) taken[j] = true;
      ids[i] = (j >= 0 && q.ids[j]) || /** @type {any} */ (window).QuizData.newId();
      alts[i] = j >= 0 ? q.alts[j] || '' : '';
    });
    q.ids = ids;
    q.alts = alts;
  }

  /* What is wrong, beside the field it is about. */
  /** @param {any} q @param {{ field: string, text: string }[]} list */
  function problems(q, list) {
    const words = _words(q);
    const say = (/** @type {string} */ field, /** @type {string} */ text) => list.push({ field: field, text: text });
    if (!words.length) say('sentence', 'Make a blank: put its answer in brackets, like [photosynthesis].');
    else if (words.some(w => !w)) say('sentence', 'Write the answer inside each pair of brackets.');
    else if (words.length > K.api.limits().blanks) say('sentence', 'A sentence can have up to 20 blanks.');
    else if (words.some(w => [...w].length > 200)) say('sentence', 'A blank’s answer can be up to 200 characters.');
    else if (_pieces(q.sentence).some(p => /[[\]]/.test(p.text || '')))
      say('sentence', 'Use brackets only round a blank’s answer.');
    else if (_pieces(q.sentence).some(p => [...(p.text || '')].length > PART_MAX))
      say('sentence', 'The words between two blanks can be up to 1,000 characters.');
    else if (q.answered && words.length !== q.saved)
      say('sentence', 'Students have answered this question, so a blank can’t be added or removed.');
    if (words.some((w, i) => _accepts(q, i).length > 20 || _accepts(q, i).some(a => [...a].length > 200)))
      say('alt', 'Each blank can accept up to 20 answers of up to 200 characters.');
  }

  /** The Word Bank's order, the same on every device: by the words lowered (toLowerCase, which no language setting
   * changes), then by their code points; never localeCompare, whose order follows the device's language and would
   * write a different bank, a change the student is told of (2026120901). @param {string} a @param {string} b */
  const _bankOrder = (a, b) => {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0;
  };

  /* As save_quiz takes it: the body, the key's answer and its rules, into the question given, which it returns (a card
     question as calc.js reads it, for the Undo bar's count of scores that change). */
  /** @param {any} q @param {any} into */
  function toSave(q, into) {
    const words = _words(q);
    into.body = {
      parts: _pieces(q.sentence)
        .filter(p => p.word !== undefined || p.text)
        .map(p => (p.word === undefined ? p.text : { id: q.ids[/** @type {number} */ (p.i)] })),
    };
    if (q.bank) into.body.bank = words.filter(Boolean).sort(_bankOrder);
    /** @type {Record<string, string[]>} */
    const answer = {};
    words.forEach((w, i) => (answer[q.ids[i]] = _accepts(q, i)));
    Object.assign(into.key, { answer: answer, why: null, rules: q.rules });
    return into;
  }

  /** "1 Point per Blank", "0.67 Points per Blank". @param {any} q */
  function _per(q) {
    const n = _words(q).length;
    const each = formatPoints((K.api.pts(q) || 0) / Math.max(1, n));
    return each + (each === '1' ? ' Point' : ' Points') + ' per Blank';
  }

  /* The Blanks list: each blank's number, word and Also Accept, and the share of the points each earns. */
  // html-safe: the words and Also Accept through esc
  /** @param {any} q */
  function _list(q) {
    const k = q.k;
    const words = _words(q);
    if (!words.length) return '';
    const rows = words
      .map(
        (w, i) =>
          `<li class="qz-blank-row"><span class="qz-blank-n">${i + 1}</span><span class="qz-blank-word">` +
          `${esc(w || 'Empty')}</span><label class="qz-also"><span class="qz-label">Also Accept</span>` +
          `<input type="text" class="qz-field" maxlength="${ALSO_MAX}" data-quiz-f="alt" ` +
          `data-k="${k}" data-j="${i}" value="${esc(q.alts[i] || '')}"${i === 0 ? K.P.bad(q, 'alt') : ''}></label></li>`,
      )
      .join('');
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-bl-${k}">Blanks</span>` +
      `<ul class="qz-blank-list" aria-labelledby="qz-bl-${k}">${rows}</ul>` +
      `<div><span class="qz-chip" id="qz-per-${k}">${_per(q)}</span></div>${K.P.err(q, 'alt')}</div>`
    );
  }

  /* The open Fill in the Blanks, below its question. */
  // html-safe: the sentence through esc
  /** @param {any} q */
  function body(q) {
    const k = q.k;
    return (
      `<div class="qz-fld"><span class="qz-sub"><span class="qz-label" id="qz-s-${k}">Sentence</span>` +
      `<button type="button" class="qz-quiet qz-make" data-qc="makeBlank" data-k="${k}">${K.I.blanks}Make a Blank` +
      `</button></span><textarea class="qz-field qz-sentence" rows="2" maxlength="${SENTENCE_MAX}" ` +
      `data-quiz-f="sentence" data-k="${k}" aria-labelledby="qz-s-${k}"${K.P.bad(q, 'sentence')}>` +
      `${esc(q.sentence)}</textarea>${K.P.err(q, 'sentence')}</div>` +
      `<div class="qz-blanks" id="qz-blanks-${k}">${_list(q)}</div>` +
      `<div class="qz-rules">${QuizCreatorShort.spelling(q)}<div class="qz-line">` +
      `<span class="qz-line-name" id="qz-bank-${k}">Word Bank</span><button type="button" class="qz-switch" ` +
      `role="switch" aria-checked="${!!q.bank}" aria-labelledby="qz-bank-${k}" data-qc="bank" data-k="${k}">` +
      `<span></span></button></div></div>`
    );
  }

  /* Make a Blank: brackets round what is selected in the Sentence, or the word the cursor is in. Nothing when that
     is nothing, or already has a bracket in it. */
  /** @param {any} q @param {(sel?: string) => void} draw */
  function _make(q, draw) {
    const sel = '.quiz-edit[data-k="' + q.k + '"] .qz-sentence';
    const box = /** @type {HTMLTextAreaElement | null} */ (document.querySelector(sel));
    if (!box) return;
    const s = box.value;
    let a = box.selectionStart;
    let b = box.selectionEnd;
    if (a === b) {
      while (a > 0 && WORD.test(s[a - 1])) a--;
      while (b < s.length && WORD.test(s[b])) b++;
    }
    while (a < b && /\s/.test(s[a])) a++;
    while (b > a && /\s/.test(s[b - 1])) b--;
    if (a === b || /[[\]]/.test(s.slice(a, b))) return box.focus();
    _resentence(q, s.slice(0, a) + '[' + s.slice(a, b) + ']' + s.slice(b));
    draw(sel);
    const now = /** @type {HTMLTextAreaElement | null} */ (document.querySelector(sel));
    if (now) now.setSelectionRange(b + 2, b + 2);
  }

  /* A click on one of its own controls; false when it is not one. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    if (qc === 'makeBlank') _make(q, draw);
    else if (qc === 'bank') {
      q.bank = !q.bank;
      draw('.quiz-edit[data-k="' + q.k + '"] [data-qc="bank"]');
    } else if (qc === 'spelling' || qc === 'spell') return QuizCreatorShort.edit(qc, q, v, draw);
    else return false;
    return true;
  }

  /* Typing (the builder's input): the Sentence redraws the Blanks list under it, so the box keeps the focus; Also
     Accept is kept; Points changes the share each blank earns. */
  /** @param {any} q @param {string} f @param {string} v @param {HTMLElement} el */
  function typed(q, f, v, el) {
    if (f === 'alt') q.alts[Number(el.dataset.j)] = v;
    if (f === 'sentence') {
      _resentence(q, v);
      K.api.redrawBelow(q.k, '#qz-blanks-' + q.k);
    }
    const per = document.getElementById('qz-per-' + q.k);
    if (per && f === 'points') per.textContent = _per(q);
  }

  /* Preview as a Student: the Word Bank and the sentence with a box in each blank, every box the same width. */
  // html-safe: the sentence and the words through esc
  /** @param {any} q */
  function preview(q) {
    const words = _words(q);
    const bank =
      q.bank && words.some(Boolean)
        ? '<ul class="qz-pv-bank">' +
          words
            .filter(Boolean)
            .sort((a, b) => a.localeCompare(b))
            .map(w => '<li>' + esc(w) + '</li>')
            .join('') +
          '</ul>'
        : '';
    const sentence = _pieces(q.sentence)
      .map(p => (p.word === undefined ? esc(p.text || '') : '<span class="qz-pv-gap"></span>'))
      .join('');
    return bank + '<p class="qz-pv-sent">' + sentence + '</p>';
  }

  /** What the key is, for the Undo bar's "the key changed". @param {any} q */
  function keyOf(q) {
    return [_words(q).map((w, i) => _accepts(q, i)), q.ids.slice(0, _words(q).length), q.rules, !!q.bank];
  }

  /** Something written in it. @param {any} q */
  const written = q => !!quizTrim(q.sentence);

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

window.QuizCreatorBlanks = QuizCreatorBlanks; // bridge until the classic files that read it import it
