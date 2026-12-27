// Whose grade a change to a class would move, before it is saved. The grade code works out every grade, once with the class
// as it is and once as if it were changed: nothing is saved, sent or told.
import type { GradeMove } from '../data-api/classMoves.ts';
import type { Fields } from '../layer/fields.ts';
import { gradesOf } from '../layer/grades/for-class.ts';
import { overallShown } from '../layer/grades/overall.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

export type { GradeMove } from '../data-api/classMoves.ts';

/** Settings of the class, as they would be. */
export type ClassChange = Partial<Fields<'class'>>;
type Layer = ReturnType<typeof layer>;

/** The class with these in place of its own. */
function asIf(classId: ClassId, change: ClassChange): Layer {
  const now = layer();
  const read: Layer['things']['read'] = (id, thing, of) => {
    const its = now.things.read(id, thing, of);
    return its && thing === 'class' && id === classId ? { ...its, ...change } : its;
  };
  return { ...now, things: { ...now.things, read } };
}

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

/** Ask only of a class that is here. A report only one side has is left out: there is nothing to compare it with. */
export function gradeMoves(classId: ClassId, change: ClassChange): readonly GradeMove[] {
  const [before, after] = [everyGrade(layer(), classId), everyGrade(asIf(classId, change), classId)];
  return [...before].flatMap(([term, was]) => {
    const now = after.get(term);
    if (!now) return [];
    return readStudents(classId, 'lastName').flatMap(({ id, name }) => {
      const [from, to] = [was.get(id) ?? '', now.get(id) ?? ''];
      return from === to ? [] : [{ studentId: id, name, term, from, to }];
    });
  });
}
