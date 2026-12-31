// Whose grade a change to a class would move, before it is saved. The grade code works out every grade, once with the class
// as it is and once as if it were changed: nothing is saved, sent or told.
import { gradesOf } from '../layer/grades/for-class.ts';
import { overallShown } from '../layer/grades/overall.ts';
import type { Edits } from './asIf.ts';
import { asIf } from './asIf.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

/** One grade that would read differently. */
export interface GradeMove {
  readonly studentId: StudentId;
  readonly name: string;
  /** The report it is on, by its term's number, or null for the year so far. */
  readonly term: number | null;
  /** As the page shows it: "B 78.9%". '' for none. */
  readonly from: string;
  readonly to: string;
}

type Layer = ReturnType<typeof layer>;

/** Every student's grade for the year so far (null) and on each report. */
function everyGrade(from: Layer, classId: ClassId) {
  const terms = from.things.read(classId, 'class', classId)?.terms ?? [];
  const ends = [{ number: null, until: null }, ...terms.map(({ number, ends }) => ({ number, until: ends || null }))];
  return new Map(
    ends.map(({ number, until }) => {
      const grades = gradesOf(from, classId, { which: 'all', until });
      const textOf = (student: Parameters<typeof overallShown>[1]): string => {
        const basis = number === null ? 'grade' : from.reports.read(classId, { student, report: number }).basis;
        return grades ? overallShown(grades, student, basis).text : '';
      };
      return [number, new Map(readStudents(classId, 'lastName').map(({ id }) => [id, textOf(id)]))] as const;
    }),
  );
}

/** Ask only of a class that is here. A report only one side has is left out: there is nothing to compare it with. `from`:
    edits not to be asked about, made on both sides. */
export function gradeMoves(classId: ClassId, edits: Edits, from: Edits = []): readonly GradeMove[] {
  const was = from.length ? asIf(classId, from) : layer();
  const [before, after] = [everyGrade(was, classId), everyGrade(asIf(classId, [...from, ...edits]), classId)];
  return [...before].flatMap(([term, had]) => {
    const now = after.get(term);
    if (!now) return [];
    return readStudents(classId, 'lastName').flatMap(({ id, name }) => {
      const [from, to] = [had.get(id) ?? '', now.get(id) ?? ''];
      return from === to ? [] : [{ studentId: id, name, term, from, to }];
    });
  });
}
