// Whose a file is, by its name, on the page of one assessment. Only a certain match is ever placed.
import type { FileMatch } from '../../../data-api/addWork.ts';
import { matchFileName, readReceivers } from '../../../data-api/addWork.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';

/** The match, among the students the page lists. */
export function matchIn(classId: ClassId, assessmentId: AssessmentId, fileName: string): FileMatch {
  const match = matchFileName(classId, fileName);
  const listed = new Set(readReceivers(classId, assessmentId)?.map(({ studentId }) => studentId));
  const studentIds = match.studentIds.filter(id => listed.has(id));
  if (match.kind === 'none' || studentIds.length) return { ...match, studentIds };
  return { ...match, kind: 'none', studentIds, doubt: 'not_listed' };
}

/** "Two students are named Chen." */
export const namedWords = (count: number, name: string): string =>
  `${count === 2 ? 'Two' : count} students are named ${name}.`;

/** Why it waits. */
export function whyWords({ kind, count, word, doubt }: FileMatch): string {
  if (kind === 'one') return 'Choose where it goes.';
  if (kind === 'many') return word ? namedWords(count, word) : 'More than one student could fit.';
  if (doubt === 'spelling') return 'The spelling is close, not the same.';
  if (doubt === 'part') return `The file name also says “${word}”.`;
  if (doubt === 'other') return 'Another student’s name is in it too.';
  if (doubt === 'date') return 'That could be a date.';
  if (doubt === 'not_listed') return 'That student is graded with a group on this assessment.';
  return doubt === 'unknown' ? 'No student here has that name.' : 'No name in the file name.';
}
