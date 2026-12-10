// @ts-check
/* A Matching question's answer, read the same way on the student page and in the teacher's app (Quiz Answers Board,
   Stage 4, slice T3; docs/decisions/2026-12-05-quiz-type-storage.md 4). Its body is { items, reuse }: the items to
   match, each { id, text }, and Matches Can Repeat; its choices are the matches, Extra Matches among them. An answer
   is each item's id to a match's id, an item not matched left out. Nothing here marks an answer: shared/calc.js does
   (quizMatchRight). */

/** The items, in the teacher's order. @param {any} body @returns {{ id: string, text: string }[]} */
export function quizMatchItems(body) {
  return (body && Array.isArray(body.items) ? body.items : []).filter(
    (/** @type {any} */ x) => x && typeof x.id === 'string' && typeof x.text === 'string',
  );
}

/** An answer as the server keeps it (fv_private.quiz_answer_of): each item's id to one of the question's matches,
   the ids in byte order as jsonb holds them; null when no item is matched or one names what the question has not.
   @param {any} q @param {unknown} answer @returns {Record<string, string> | null} */
export function quizMatchForm(q, answer) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null;
  const said = /** @type {Record<string, unknown>} */ (answer);
  const items = quizMatchItems(q.body).map(x => x.id);
  const matches = (Array.isArray(q.choices) ? q.choices : []).map((/** @type {any} */ c) => c.id);
  const keys = Object.keys(said).sort();
  if (!keys.length || keys.some(k => items.indexOf(k) < 0 || matches.indexOf(said[k]) < 0)) return null;
  /** @type {Record<string, string>} */
  const out = {};
  keys.forEach(k => (out[k] = /** @type {string} */ (said[k])));
  return out;
}

/** An answer's pairs as words, item by item: "Nucleus → Holds the cell’s instructions; Chloroplast → —", a dash for
   an item not matched. The key's answer reads the same way. @param {any} q @param {unknown} answer */
export function quizMatchWords(q, answer) {
  const said = answer && typeof answer === 'object' && !Array.isArray(answer) ? /** @type {any} */ (answer) : {};
  const text = (/** @type {unknown} */ id) =>
    ((Array.isArray(q.choices) ? q.choices : []).find((/** @type {any} */ c) => c.id === id) || { text: '—' }).text;
  return quizMatchItems(q.body)
    .map(x => x.text + ' → ' + text(said[x.id]))
    .join('; ');
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { quizMatchItems, quizMatchForm, quizMatchWords });
