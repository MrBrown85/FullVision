// What a Return says of the students it gives grades to, and of those it leaves out.
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isLocked } from './pressed.ts';
import { markOn } from './separate.ts';
import { everyone, readStudents } from './students.ts';

/** What a Return of this many is called, and what it asks first. */
export const returnWords = (count: number) => ({
  label: `Return ${count} Graded`,
  question: `Return ${count} ${count === 1 ? 'Grade' : 'Grades'} Now?`,
});

/** "Fatima, Mateo and Ines". */
export const inWords = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1) ?? ''}`;

/** A to Z. */
export const firstNames = (classId: ClassId, students: readonly StudentId[]): readonly string[] =>
  readStudents(classId, 'lastName')
    .filter(({ id }) => students.includes(id))
    .map(({ shortName }) => shortName)
    .sort((one, other) => one.localeCompare(other));

/** "Avery, Mia, Sam and 1 other". */
export function someNames(classId: ClassId, students: readonly StudentId[]): string {
  const names = firstNames(classId, students);
  const others = names.length - 3;
  return inWords(others > 0 ? [...names.slice(0, 3), `${others} ${others === 1 ? 'other' : 'others'}`] : names);
}

/** "4 drafts: Avery, Mia, Sam and 1 other can’t see them yet." `count`: how many drafts, where someone has two. */
export const draftsSentence = (classId: ClassId, students: readonly StudentId[], count = students.length): string =>
  `${count} ${count === 1 ? 'draft' : 'drafts'}: ${someNames(classId, students)} can’t see ${count === 1 ? 'it' : 'them'} yet.`;

/** Those who write a quiz on a later day than the class, and are still to. Until they have, nobody is shown which answers
    were right. */
export function answersWaitFor(classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] {
  const { tries, work, today } = layer();
  const settings = work.read(classId, assessmentId)?.quiz;
  if (!settings || settings.shows === 'grade') return [];
  return everyone(classId).flatMap(({ id }) => {
    const cell = { classId, studentId: id, assessmentId };
    const day = markOn(cell).parts['writeOn/']?.put;
    if (typeof day !== 'string' || isLocked(cell)) return [];
    const all = tries.of(classId, { student: id, work: assessmentId });
    if (all.some(({ isReopened, sentAt }) => isReopened && !sentAt)) return [id];
    const hasLeft = !settings.tries || all.length < settings.tries || all.some(({ sentAt }) => !sentAt);
    return day >= today(classId) && hasLeft && markOn(cell).parts['quiz/'] === undefined ? [id] : [];
  });
}
