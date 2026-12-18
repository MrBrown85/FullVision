// @ts-check
/* A quiz's Number With a Unit on the student page (Quiz Answers Board, Stage 4, slice T5; board Types2): the box, the
   unit printed beside it (none with Unit Required: the reply says unit_hidden, and the student types it), and under it
   what the box reads as, "= 2.25" for a fraction or "Not a Number" when it is not one the question takes
   (shared/quiz-number.js). The answer is the text as typed, kept when it reads as a number. The box always opens the
   full keyboard, with no capitals or corrections: a decimal pad has no "/", no space and no letters, and a unit may
   always be typed (with Unit Required it must be). A number question with no body is drawn and kept as it always was
   (s/question-kinds.js). s/quiz-model.js reads the reply and the answer through bodyFrom and kept; s/quiz-view.js
   reads the box through typed. Text reaches the HTML only through esc. */
import {
  QUIZ_NUMBER_TEXT_MAX,
  QUIZ_NUMBER_UNIT_MAX,
  quizNumberRead,
  quizNumberReadBack,
  quizNumberWords,
} from '../shared/quiz-number.ts';
import { esc } from '../shared/html.ts';
import { quizAnswerText } from '../shared/quiz-try-rules.ts';
import type { QzNumberBody, QzQuestion } from './quiz-model.ts';

export const StudentQuizNumber = (function () {
  'use strict';

  /** A number question's body as the reply sends it: { unit, fractions } or { unit_hidden, fractions } (Unit
   * Required, 2026120805), or null for none. A unit is never drawn where the reply says it is hidden.
   **/
  function bodyFrom(raw: unknown): QzNumberBody | null {
    const b = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as {
      unit_hidden?: unknown;
      unit?: unknown;
      fractions?: unknown;
    };
    const out = {} as QzNumberBody;
    if (b.unit_hidden === true) out.unit_hidden = true;
    else if (typeof b.unit === 'string' && b.unit.trim()) out.unit = b.unit.trim().slice(0, QUIZ_NUMBER_UNIT_MAX);
    if (b.fractions === true) out.fractions = true;
    return out.unit || out.unit_hidden || out.fractions ? out : null;
  }

  /** The answer this question can hold: a number, or with a body the text as typed when it reads as a number.
   **/
  function kept(q: QzQuestion, v: unknown) {
    if (typeof v === 'number') return isFinite(v) ? v : undefined;
    return q.body && quizNumberRead(v, q.body) ? quizAnswerText(v) : undefined;
  }

  /** The words for an answer or the key's, shown rather than drawn ("2 1/4 cups", "2.25 cups").*/
  function describe(q: QzQuestion, a: unknown) {
    return kept(q, a) === undefined ? '' : quizNumberWords(q, a);
  }

  /* The question: its prompt as the box's label, the box and its unit, and the read-back. */
  // html-safe: the prompt, the unit, the answer and ids through esc
  function body(q: { id: string; prompt?: string; body?: unknown }, v: unknown) {
    const id = 'q-' + q.id;
    const said = typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : '';
    const read = quizNumberReadBack(said, q.body as QzNumberBody | null | undefined);
    const unit = (q.body as QzNumberBody).unit
      ? `<span class="sp-quiz-unit" id="${esc(id)}-u">${esc((q.body as QzNumberBody).unit)}</span>`
      : '';
    return (
      `<label class="sp-q" id="${esc(id)}-p" for="${esc(id)}">${esc(q.prompt || '')}</label>` +
      `<div class="sp-quiz-num"><input class="sp-input sp-quiz-number" id="${esc(id)}" type="text" ` +
      `inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ` +
      `maxlength="${QUIZ_NUMBER_TEXT_MAX}" data-q="${esc(q.id)}" data-kind="number"` +
      `${unit ? ` aria-describedby="${esc(id)}-u"` : ''} value="${esc(said)}">${unit}</div>` +
      `<p class="sp-quiz-hint sp-quiz-read${read === 'Not a Number' ? ' is-warn' : ''}" id="${esc(id)}-hint" ` +
      `role="status">${esc(read)}</p>`
    );
  }

  /** The box typed in: the answer to keep (null clears it) and the read-back, whose look it sets.*/
  function typed(q: QzQuestion, el: Element): { q: QzQuestion; value: string | null; hint: string } {
    const raw = (el as HTMLInputElement).value;
    const hint = quizNumberReadBack(raw, q.body);
    const line = el.ownerDocument && el.ownerDocument.getElementById('q-' + q.id + '-hint');
    if (line) line.classList.toggle('is-warn', hint === 'Not a Number');
    return { q: q, value: kept(q, raw) === undefined ? null : quizAnswerText(raw), hint: hint };
  }

  /* Demo Mode's sample quiz asks this last when the quizTypes switch is on (s/quiz.js): the question as the `quiz`
     route sends it, its key, and the answer its returned try holds, a mixed number with the unit. */
  const SAMPLE = {
    question: {
      id: 'dq10',
      kind: 'number',
      prompt: 'A plant grows 3/4 cm each week. How much does it grow in 3 weeks?',
      points: 1,
      multiple: false,
      choices: null,
      body: { unit: 'cm', fractions: true },
    },
    key: { answer: 2.25, tolerance: null, why: 'Three weeks of 3/4 cm is 9/4 cm, which is 2 1/4 cm or 2.25 cm.' },
    answer: '2 1/4 cm',
  };

  return { SAMPLE: SAMPLE, bodyFrom: bodyFrom, kept: kept, describe: describe, body: body, typed: typed };
})();

window.StudentQuizNumber = StudentQuizNumber; // bridge until the classic files that read it import it
