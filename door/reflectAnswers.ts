// What students wrote in a class's reflections. These are their own words and self-ratings: none is a grade, and none
// is averaged. They come with the class.
import type { Sent } from '../data-api/reflectAnswers.ts';
import { answersIn } from '../data-api/reflectAnswers.ts';
import { kept } from './changes.ts';
import type { ClassId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { formIn } from './reflectionForms.ts';

export { answerSaid } from '../data-api/reflectAnswers.ts';
export type * from '../data-api/reflectAnswers.ts';

/** For those in the class now. */
export const readSent = kept((classId: ClassId, reflectionId: string): readonly Sent[] => {
  const form = formIn(classId, reflectionId);
  if (!form) return [];
  const replies = layer().forms.replies(classId, form.id);
  return layer()
    .students.list(classId)
    .flatMap(({ id }) => {
      const sent = replies.find(({ student }) => student === id);
      return sent ? [{ studentId: id, at: sent.sentAt, answers: answersIn(sent.answers) }] : [];
    });
});

export const areAnswersRead = (classId: ClassId): boolean => isHere(classId);
export const askForAnswers = (_classId: ClassId): void => undefined;
