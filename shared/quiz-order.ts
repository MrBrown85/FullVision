// @ts-check
/* An Ordering question's answer, read the same way on the student page and in the teacher's app (Quiz Answers Board,
   Stage 4, slice T4; docs/decisions/2026-12-05-quiz-type-storage.md 5). Its choices are the items, saved in the right
   order, which is the key. An answer is every item's id once, in the student's order. Nothing here marks an answer:
   shared/calc.js does (quizOrderRight). */

/** An answer as the server keeps it (fv_private.quiz_answer_of): every item's id once, in the student's order; null
   when it is not that.*/
export function quizOrderForm(q: Pick<CalcQuizQuestion, 'choices'>, answer: unknown): string[] | null {
  const ids = (Array.isArray(q.choices) ? q.choices : []).map(c => c.id);
  if (!Array.isArray(answer) || !ids.length || answer.length !== ids.length) return null;
  return answer.every((id, i) => ids.indexOf(id) >= 0 && answer.indexOf(id) === i) ? answer.slice() : null;
}

/** An item's words, or a dash for an id the question does not have.*/
export function quizOrderText(q: Pick<CalcQuizQuestion, 'choices'>, id: unknown): string {
  return ((Array.isArray(q.choices) ? q.choices : []).find(c => c.id === id) || { text: '—' }).text;
}

/** An order as words, place by place: "1. Arrest; 2. Charge laid; 3. Trial". The key reads the same way.
 */
export function quizOrderWords(q: Pick<CalcQuizQuestion, 'choices'>, answer: unknown) {
  return (Array.isArray(answer) ? answer : []).map((id, i) => i + 1 + '. ' + quizOrderText(q, id)).join('; ');
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { quizOrderForm, quizOrderText, quizOrderWords });
