// Preview as a Student for the Mac: what each press answers. A question's answer is at its place in the list.
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { firstMissing, moved, pressed, put } from '../model/previewAnswers.ts';

/** The place of the first starred question still to answer. -1 for none. */
export const previewMissing = (
  questions: readonly ReflectQuestion[],
  answers: readonly (readonly string[])[],
): number => firstMissing(questions, new Map(answers.map((answer, at) => [at, answer])));

export const previewPressed = (was: readonly string[], option: string, isMultiple: boolean): readonly string[] =>
  pressed(was, option, isMultiple);

export const previewPut = (was: readonly string[], at: number, to: string): readonly string[] => put(was, at, to);

export const previewMoved = (items: readonly string[], at: number, by: 1 | -1): readonly string[] =>
  moved(items, at, by);
