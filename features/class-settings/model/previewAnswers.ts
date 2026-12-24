// Preview as a Student: what a teacher answers while trying a reflection out. It is never saved and never sent.
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';

/** What was answered, by the question's place: the options chosen, the words typed, a column for each statement, or the
    items in their order. */
export type Answers = ReadonlyMap<number, readonly string[]>;

const isComplete = ({ kind, statements }: ReflectQuestion, answer: readonly string[]): boolean =>
  kind === 'likert' ? statements.every((_, at) => answer[at]) : answer.some(each => each.trim());

/** The place of the first starred question a student would have to answer before sending. -1 for none. */
export const firstMissing = (questions: readonly ReflectQuestion[], answers: Answers): number =>
  questions.findIndex(
    (question, at) =>
      question.kind !== 'section' && question.isRequired && !isComplete(question, answers.get(at) ?? []),
  );

/** One option pressed: it takes the last one's place, unless the question takes several. */
export const pressed = (was: readonly string[], option: string, isMultiple: boolean): readonly string[] =>
  isMultiple ? (was.includes(option) ? was.filter(each => each !== option) : [...was, option]) : [option];

export const put = (was: readonly string[], at: number, to: string): readonly string[] =>
  Array.from({ length: Math.max(was.length, at + 1) }, (_, place) => (place === at ? to : (was[place] ?? '')));

/** An item moved up or down by one. */
export function moved(items: readonly string[], at: number, by: 1 | -1): readonly string[] {
  const [one, other] = [items[at], items[at + by]];
  return one === undefined || other === undefined ? items : put(put(items, at, other), at + by, one);
}
