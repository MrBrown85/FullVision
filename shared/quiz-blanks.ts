// @ts-check
/* A Fill in the Blanks question's answer, read the same way on the student page and in the teacher's app (Quiz
   Answers Board, Stage 4, slice T2; docs/decisions/2026-12-05-quiz-type-storage.md 3). Its body is { parts, bank }:
   the sentence as text pieces with { id } for each blank, and the Word Bank, if any. An answer is each blank's id to
   its text. Nothing here marks an answer: shared/calc.js does (quizBlanksRight). */

import { quizAnswerText } from './quiz-try-rules.ts';

/**
 * The blanks' ids, in the sentence's order.
 **/
export function quizBlankIds(body: CalcQuizBody | null | undefined): string[] {
  const parts = body && Array.isArray(body.parts) ? body.parts : [];
  return parts.filter(p => p && typeof p === 'object' && typeof p.id === 'string').map(p => (p as { id: string }).id);
}

/** An answer as the server keeps it (fv_private.quiz_answer_of): each blank's text trimmed (quizAnswerText), an
   empty one left out, the ids in byte order as jsonb holds them; null when no blank is filled or a text is over 200
   characters.*/
export function quizBlanksForm(body: CalcQuizBody | null | undefined, answer: unknown): Record<string, string> | null {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return null;
  const said = answer as Record<string, unknown>;
  const out: Record<string, string> = {};
  let bad = false;
  quizBlankIds(body)
    .sort()
    .forEach(id => {
      const t = quizAnswerText(said[id]);
      if ([...t].length > 200) bad = true;
      else if (t) out[id] = t;
    });
  return bad || !Object.keys(out).length ? null : out;
}

/** An answer's words, blank by blank: "photosynthesis / — / cells", a dash for an empty blank. With a key's answer
   (each blank's id to its accepted answers), each blank's first.*/
export function quizBlanksWords(body: CalcQuizBody | null | undefined, answer: unknown) {
  const said = (answer && typeof answer === 'object' && !Array.isArray(answer) ? answer : {}) as Record<
    string,
    string | string[]
  >;
  return quizBlankIds(body)
    .map(id => {
      const w = Array.isArray(said[id]) ? said[id][0] : said[id];
      return typeof w === 'string' && w.trim() ? w.trim() : '—';
    })
    .join(' / ');
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { quizBlankIds, quizBlanksForm, quizBlanksWords });
