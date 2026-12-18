import type { QuizPayload } from './data-quizzes.ts';
// @ts-check
/* A quiz's passages for shared/data-quizzes.js (Quiz Answers Board, Stage 4, slice T7;
   docs/decisions/2026-12-05-quiz-type-storage.md 7). A passage is a title and a text that questions sit under; it
   scores nothing. save_quiz takes them as `passages`, each { id, title, text } with an id this device makes, and a
   question names its own in `passage_id`; list_quiz answers them the same way. Checked here as save_quiz checks them,
   so Demo Mode never keeps a quiz the server would refuse. */

export const QUIZ_PASSAGES_MAX = 50;
export const QUIZ_PASSAGE_TITLE_MAX = 200;
export const QUIZ_PASSAGE_TEXT_MAX = 10000;

/**
 * What save_quiz would refuse in a quiz's passages, or in a question's passage_id: its detail, or null. Passages may
 * be left out (none).
 * @param p the payload*/
export function quizPassagesProblem(p: QuizPayload & AnyMap): string | null {
  const all = p.passages === undefined ? [] : p.passages;
  const fits = (v: unknown, max: number) => typeof v === 'string' && !!_quizText(v) && _quizText(v).length <= max;
  const ok =
    Array.isArray(all) &&
    all.length <= QUIZ_PASSAGES_MAX &&
    all.every(
      (e, i) =>
        _plainObject(e) &&
        Object.keys(e).sort().join() === 'id,text,title' &&
        typeof e.id === 'string' &&
        _QUIZ_V4.test(e.id) &&
        all.findIndex(x => x && x.id === e.id) === i &&
        fits(e.title, QUIZ_PASSAGE_TITLE_MAX) &&
        fits(e.text, QUIZ_PASSAGE_TEXT_MAX),
    );
  if (!ok) {
    return (
      'Passages must each have an id (a random version-4 UUID used once), a title (1 to 200 characters) and a text ' +
      '(1 to 10000 characters), 50 at most.'
    );
  }
  const at = (p.questions || []).findIndex(
    q => _plainObject(q) && q.passage_id != null && !all.some(e => e.id === q.passage_id),
  );
  return at < 0 ? null : 'Question ' + (at + 1) + ": its passage is not one of this quiz's";
}

/** The passage a question sits under, as the student's page is sent it ({ id, title, text }), or null.
 * @param reply the quiz as list_quiz answers it*/
export function quizPassageOf(
  reply: Pick<QuizReply, 'passages'> | null,
  q: { passage_id?: string | null } | null | undefined,
) {
  const p = q && q.passage_id && reply ? (reply.passages || []).find(x => x && x.id === q.passage_id) : null;
  return p ? { id: p.id, title: p.title, text: p.text } : null;
}

/** A saved quiz's passages as Demo Mode keeps them, trimmed as save_quiz trims them; none (undefined) when it has
   none, so a quiz with no passage is kept as it always was.*/
export function quizPassagesKept(payload: QuizPayload) {
  const all = payload.passages || [];
  if (!all.length) return undefined;
  return all.map(e => ({ id: e.id, title: _quizText(e.title), text: _quizText(e.text) }));
}

/**
 * A quiz's passages onto a copy of it in another class: each with a new id, and the copy's questions' passage_id
 * moved to match, so each class's quiz stands alone (a passage's id is its quiz's own). The payload back; nothing
 * added when the source has none.
 * @param reply the source @param payload the copy, its questions in
 *   the source's order
 */
export function quizPassagesCopied(reply: Pick<QuizReply, 'passages' | 'questions'>, payload: QuizPayload) {
  const ids: Record<string, string> = {};
  if (!(reply.passages || []).length) return payload;
  payload.passages = (reply.passages || []).map(p => {
    ids[p.id] = quizNewId();
    return { id: ids[p.id], title: p.title, text: p.text };
  });
  payload.questions.forEach((q, i: number) => {
    const from = reply.questions[i];
    if (from && ids[from.passage_id as string]) q.passage_id = ids[from.passage_id as string];
  });
  return payload;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { quizPassagesProblem, quizPassageOf, quizPassagesKept, quizPassagesCopied });
