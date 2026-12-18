// @ts-check
/* A Number With a Unit's answer typed as text, read the same way on the student page and in the teacher's app (Quiz
   Answers Board, Stage 4, slice T5; docs/decisions/2026-12-05-quiz-type-storage.md 6). A number question's body is
   { unit, fractions }, either or both: the unit printed beside the box, and Fractions Accepted. With a body the
   student's answer is the text as typed (1 to 100 characters): a number, with a decimal point or a decimal comma
   ("1,5"), or with Fractions a fraction ("9/4") or a mixed number ("2 1/4"); then, with a unit, the unit if the
   student typed one ("2 1/4 cups"). With Unit Required the student is sent { unit_hidden: true } in place of the unit
   (quizStudentBody) and may type any unit after the number. With no body the answer is a number, as it always was.
   Nothing here marks an answer: shared/calc.js does (quizNumberResult). */

import { quizAnswerText } from './quiz-try-rules.ts';

export const QUIZ_NUMBER_TEXT_MAX = 100;
export const QUIZ_NUMBER_UNIT_MAX = 20;

/** The typed text as a number and the unit after it ('' for none), or null when it is not a number this question
   takes: a fraction without Fractions, words after the number without a unit, a fraction over 0, or beyond 10^12
   either way.*/
export function quizNumberRead(
  text: unknown,
  body: CalcQuizBody | null | undefined,
): { value: number; unit: string; fraction: boolean } | null {
  const b: CalcQuizBody = body || {};
  const t = quizAnswerText(text);
  const m = /^([-+]?)\s*(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:[.,]\d*)?|[.,]\d+))(.*)$/.exec(t);
  if (!m || [...t].length > QUIZ_NUMBER_TEXT_MAX) return null;
  const unit = m[8].trim();
  const fraction = m[2] != null || m[5] != null;
  const unitOk = !!b.unit || b.unit_hidden === true; // with Unit Required the student is not shown it, and types it
  if ((fraction && b.fractions !== true) || (unit && !unitOk) || /^[\d/.,]/.test(unit)) return null;
  const [whole, top, under] = m[2] != null ? [+m[2], +m[3], +m[4]] : [0, +m[5], +m[6]];
  if (fraction && !under) return null;
  const size = fraction ? whole + top / under : Number(m[7].replace(',', '.'));
  const value = m[1] === '-' ? -size : size;
  return isFinite(value) && Math.abs(value) <= 1e12 ? { value: value + 0, unit: unit, fraction: fraction } : null;
}

/** A question's body as the student is sent it (student_submit._quiz_questions, 2026120805): a Number With a Unit
   whose key has Unit Required goes without its unit and says unit_hidden, so the student types the unit and is not
   shown it; every other body as it is. Preview as a Student reads the teacher's question through it.
   @param q a question as the teacher's app holds it, its key on it*/
export function quizStudentBody(q: CalcQuizQuestion | null | undefined): CalcQuizBody | null {
  const b = q && q.body;
  const rules = (q && q.key && q.key.rules) || {};
  if (!b || q.kind !== 'number' || !Object.prototype.hasOwnProperty.call(b, 'unit') || rules.unit_required !== true) {
    return b || null;
  }
  const out = Object.assign({}, b, { unit_hidden: true });
  delete out.unit;
  return out;
}

/** A unit as it is compared: capitals, every space and a closing full stop ignored ("Cups." is "cups", "m / s" is
   "m/s").*/
export function quizNumberUnit(s: unknown) {
  return String(s == null ? '' : s)
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\.$/, '');
}

/** A number with a point and no zeros after, to at most `places` decimal places: four in the Quiz Creator's chip (the
   teacher's own right answer), two in the student's read-back, as the board draws it. */
export function quizNumberFigure(n: number, places: number = 4) {
  const k = 10 ** places;
  return String(Math.round(n * k) / k);
}

/** The fractions a number is, over 2 to 16, as Fractions Accepted takes them: { improper: '9/4', mixed: '2 1/4' }, the
   mixed form only past 1; null for a whole number or one that is no such fraction.*/
export function quizNumberFractions(n: number) {
  if (!isFinite(n) || Number.isInteger(n)) return null;
  const sign = n < 0 ? '-' : '';
  const x = Math.abs(n);
  for (let d = 2; d <= 16; d++) {
    const top = Math.round(x * d);
    if (Math.abs(top / d - x) > 1e-9) continue;
    const whole = Math.floor(top / d);
    return { improper: sign + top + '/' + d, mixed: whole ? sign + whole + ' ' + (top - whole * d) + '/' + d : null };
  }
  return null;
}

/** What the student sees under the box as they type: "= 2.25" for a fraction (to two decimal places, "1/3" reads
   "= 0.33"), "Not a Number" when it is not one this question takes, nothing for a plain number or an empty box.
  */
export function quizNumberReadBack(text: unknown, body: CalcQuizBody | null | undefined) {
  if (!quizAnswerText(text)) return '';
  const r = quizNumberRead(text, body);
  return !r ? 'Not a Number' : r.fraction ? '= ' + quizNumberFigure(r.value, 2) : '';
}

/** A number answer as words: the text as typed, or a number with the question's unit after it ("2.25 cups").
 */
export function quizNumberWords(q: Pick<CalcQuizQuestion, 'body'> | null | undefined, answer: unknown) {
  if (typeof answer === 'string') return answer;
  if (typeof answer !== 'number' || !isFinite(answer)) return '';
  const unit = q && q.body && typeof q.body.unit === 'string' ? q.body.unit : '';
  return String(answer) + (unit ? ' ' + unit : '');
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  QUIZ_NUMBER_TEXT_MAX,
  QUIZ_NUMBER_UNIT_MAX,
  quizNumberRead,
  quizStudentBody,
  quizNumberUnit,
  quizNumberFigure,
  quizNumberFractions,
  quizNumberReadBack,
  quizNumberWords,
});
