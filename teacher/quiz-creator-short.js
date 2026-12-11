// @ts-check
/* The Quiz Creator's Short Answer (docs/plans/quiz-board-build-plan.md, Stage 4, slice T1; board Types2): its
   accepted answers, the Spelling row (Ignore Capitals, Ignore Extra Spaces, Ignore Accents), Other Answers (Wrong
   or To Assess) and Test an Answer, which asks calc.js how the key marks what is typed. Part of the open question
   (teacher/quiz-creator-edit.js). Its clicks come through teacher/quiz-creator-keys.js and its typing through the
   builder (teacher/quiz-builder.js). Typed words reach the HTML only through esc. */
import { QuizCreator } from './quiz-creator.js';
import { QuizCreatorEdit } from './quiz-creator-edit.js';
import { esc } from '../shared/html.js';
import { quizAnswerText } from '../shared/quiz-try-rules.js';

export var QuizCreatorShort = (function () {
  'use strict';

  /** @type {any} */
  let api = null; // the builder's readers
  /** @type {any} */
  let I = {}; // the board's icons
  /** @type {any} */
  let P = null; // the drawing's shared pieces

  const SPELLING = [
    ['ignore_caps', 'Ignore Capitals', 'Capitals'],
    ['ignore_spaces', 'Ignore Extra Spaces', 'Extra Spaces'],
    ['ignore_accents', 'Ignore Accents', 'Accents'],
  ];
  /** @type {Record<string, string[]>} */
  const RESULT = { right: ['is-range', 'Right'], waiting: ['is-wait', 'To Assess'], wrong: ['is-none', 'Wrong'] };

  /** @param {{ api: any, I: any, P: any }} kit */
  function bind(kit) {
    ({ api, I, P } = kit);
  }

  /* A new Short Answer: one accepted answer to write, and Spelling and Other Answers as the board sets them first
     (Fill in the Blanks takes the same Spelling, with no Other Answers). */
  /** @param {any} q */
  function fresh(q) {
    q.answers = [''];
    q.rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: 'assess' };
  }

  /* "Ignores Capitals and Extra Spaces", or "Exact Match". */
  /** @param {any} rules */
  function _spellingWords(rules) {
    let on = SPELLING.filter(x => rules[x[0]]).map(x => x[2]);
    if (!on.length) return 'Exact Match';
    return 'Ignores ' + (on.length > 1 ? on.slice(0, -1).join(', ') + ' and ' + on[on.length - 1] : on[0]);
  }

  /* Test an Answer's chip, its class and its word: how the key marks what was typed, or none while nothing is. */
  /** @param {any} q @param {string} said @returns {string[]} */
  function _result(q, said) {
    // Trimmed as the server and the student's page trim it (shared/quiz-try-rules.js).
    let typed = quizAnswerText(said);
    if (!typed) return ['qz-try-result', ''];
    let r = RESULT[quizShortResult({ answer: api.accepted(q), rules: q.rules }, typed)];
    return ['qz-try-result qz-chip ' + r[0], r[1]];
  }

  /* The Spelling row, its three switches shown when it is open (Fill in the Blanks has it too). */
  /** @param {any} q */
  function spelling(q) {
    let k = q.k;
    let open = QuizCreator.ui().spelling === k;
    let switches = SPELLING.map(
      x =>
        `<div class="qz-line"><span class="qz-line-name" id="qz-${x[0]}-${k}">${x[1]}</span><button type="button" ` +
        `class="qz-switch" role="switch" aria-checked="${!!q.rules[x[0]]}" aria-labelledby="qz-${x[0]}-${k}" ` +
        `data-qc="spell" data-k="${k}" data-v="${x[0]}"><span></span></button></div>`,
    ).join('');
    return (
      `<button type="button" class="qz-rule-row" data-qc="spelling" data-k="${k}" ` +
      `aria-expanded="${open}"><span class="qz-line-name">Spelling</span>` +
      `<span class="qz-rule-val">${_spellingWords(q.rules)}</span><span class="qz-chev">${I.chev}</span></button>` +
      (open ? `<div class="qz-rule-body">${switches}</div>` : '')
    );
  }

  /* The open Short Answer, below its question. */
  // html-safe: the accepted answers and the tested answer through esc
  /** @param {any} q */
  function body(q) {
    let L = api.limits();
    let k = q.k;
    let U = QuizCreator.ui();
    let tried = U.test && U.test.k === k ? U.test.text : '';
    let chip = _result(q, tried);
    let rows = q.answers
      .map(
        (/** @type {string} */ a, /** @type {number} */ j) =>
          `<li class="qz-ans-row"><input type="text" class="qz-field" maxlength="${L.short}" data-quiz-f="accepted" ` +
          `data-k="${k}" data-j="${j}" value="${esc(a)}" aria-label="Accepted answer ${j + 1}"` +
          `${j === 0 ? P.bad(q, 'answers') : ''}><button type="button" class="qz-icon" data-qc="rmAnswer" ` +
          `data-k="${k}" data-v="${j}" aria-label="Remove accepted answer ${j + 1}"` +
          `${q.answers.length <= 1 ? ' disabled' : ''}>${I.trash}</button></li>`,
      )
      .join('');
    let add =
      q.answers.length < L.shortAnswers
        ? `<button type="button" class="qz-quiet qz-ans-add" data-qc="addAnswer" data-k="${k}">${I.plus}Add Accepted Answer</button>`
        : '';
    let others = [
      ['wrong', 'Wrong'],
      ['assess', 'To Assess'],
    ]
      .map(x => QuizCreatorEdit.seg('others', k, x[0], q.rules.others === x[0]) + '>' + x[1] + '</button>')
      .join('');
    return (
      `<div class="qz-fld"><span class="qz-label" id="qz-a-${k}">Accepted Answers</span>` +
      `<ul class="qz-ans-list" aria-labelledby="qz-a-${k}">${rows}</ul>${add}${P.err(q, 'answers')}</div>` +
      `<div class="qz-rules">${spelling(q)}` +
      `<div class="qz-line"><span class="qz-line-name" id="qz-o-${k}">Other Answers</span>` +
      `<div class="qz-seg qz-seg-sm" role="radiogroup" aria-labelledby="qz-o-${k}">${others}</div></div></div>` +
      `<div class="qz-try"><label class="qz-fld"><span class="qz-label">Test an Answer</span>` +
      `<input type="text" class="qz-field qz-test" maxlength="${L.short}" data-quiz-f="test" data-k="${k}" ` +
      `value="${esc(tried)}"></label>` +
      `<span class="${chip[0]}" id="qz-try-${k}" role="status">${chip[1]}</span></div>`
    );
  }

  /* A click on one of a Short Answer's own controls; false when it is not one. */
  /** @param {string} qc @param {any} q @param {string} v @param {(sel?: string) => void} draw */
  function edit(qc, q, v, draw) {
    let at = '.quiz-edit[data-k="' + q.k + '"] ';
    if (qc === 'addAnswer') {
      q.answers.push('');
      draw(at + '.qz-ans-row:last-child .qz-field');
    } else if (qc === 'rmAnswer') {
      q.answers.splice(Number(v), 1);
      draw(at + '.qz-ans-row:nth-child(' + Math.max(1, Number(v)) + ') .qz-field');
    } else if (qc === 'spelling') {
      let U = QuizCreator.ui();
      U.spelling = U.spelling === q.k ? '' : q.k;
      draw(at + '[data-qc="spelling"]');
    } else if (qc === 'spell') {
      q.rules[v] = !q.rules[v];
      draw(at + '[data-qc="spell"][data-v="' + v + '"]');
    } else if (qc === 'others') {
      q.rules.others = v;
      draw(at + '[data-qc="others"][data-v="' + v + '"]');
    } else return false;
    return true;
  }

  /* Typing in an accepted answer or in Test an Answer (the builder's input): Test an Answer's chip only, so the box
     keeps the focus. */
  /** @param {any} q @param {string} f @param {string} v */
  function typed(q, f, v) {
    let U = QuizCreator.ui();
    if (f === 'test') U.test = { k: q.k, text: v };
    let out = document.getElementById('qz-try-' + q.k);
    if (!out) return;
    [out.className, out.textContent] = _result(q, U.test && U.test.k === q.k ? U.test.text : '');
  }

  return { bind: bind, fresh: fresh, body: body, spelling: spelling, edit: edit, typed: typed };
})();

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { QuizCreatorShort });
