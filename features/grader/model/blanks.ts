// A rubric with some criteria scored and some not. Its grade comes from those scored, so before it is returned the teacher is
// asked (docs/decisions/topics/assignments-and-grader.md, "Returning and Taking Back").
import type { StudentId } from '../../../data-api/ids.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import { inWords } from './inWords.ts';

export const BLANKS_DOOR = { readMark, readMarking, readStudents };
type BlankReads = typeof BLANKS_DOOR;
type Work = Pick<Cell, 'classId' | 'assessmentId'>;

/** The criteria a student has no level on, by name. Empty with none scored, where there is no grade to be wrong; under
    Missing or Excused; and on work with no rubric. */
function blankRows(cell: Cell, door: BlankReads): readonly string[] {
  const marking = door.readMarking(cell.classId, cell.assessmentId);
  const { levels, locked } = door.readMark(cell);
  if (!marking || marking.kind === 'competencies' || locked) return [];
  const blank = marking.rows.filter(({ id }) => !levels[id]);
  return blank.length < marking.rows.length ? blank.map(({ name }) => name || LABELS.criterion) : [];
}

/** "Evidence and Style aren’t scored yet." '' when none of these students has a blank. In a group whose members differ, it
    says whose: "Evidence isn’t scored yet for Ben." */
export function blanksSaid(work: Work, studentIds: readonly StudentId[], door: BlankReads): string {
  const students = door.readStudents(work.classId, 'lastName');
  const alike = new Map<string, { readonly rows: readonly string[]; readonly names: string[] }>();
  for (const studentId of studentIds) {
    const rows = blankRows({ ...work, studentId }, door);
    if (!rows.length) continue;
    const same = alike.get(rows.join('|')) ?? { rows, names: [] };
    same.names.push(students.find(({ id }) => id === studentId)?.shortName ?? '');
    alike.set(rows.join('|'), same);
  }
  return [...alike.values()]
    .map(({ rows, names }) => {
      const whose = names.length < studentIds.length ? ` for ${inWords(names)}` : '';
      return `${inWords(rows)} ${rows.length > 1 ? 'aren’t' : 'isn’t'} scored yet${whose}.`;
    })
    .join(' ');
}

/** Which of these students have some criteria blank. */
export const withBlanks = (work: Work, studentIds: readonly StudentId[], door: BlankReads): readonly StudentId[] =>
  studentIds.filter(studentId => blankRows({ ...work, studentId }, door).length > 0);

/** Said before many are returned at once: "2 students have criteria not scored yet." '' for none. */
export const countSaid = (count: number): string =>
  count ? `${count} ${count === 1 ? 'student has' : 'students have'} criteria not scored yet.` : '';
