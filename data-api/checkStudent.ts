// Check With a Student: one student's grade laid out, as the class is or as it would be under a scale not saved. It is the
// year so far, whatever term is on screen.
import type { Scale } from './percentSetup.ts';
import { stored, readPercentSetup } from './percentSetup.ts';
import type { Json } from '../layer/change.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { overallShown } from '../layer/grades/overall.ts';
import { scaleFrom } from '../layer/grades/scale.ts';
import { levelText, stepText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { shortHeadingOf } from './competencyNames.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

export interface CheckedCompetency {
  readonly key: string;
  readonly code: string;
  /** Each that counts, the oldest first: "3+". */
  readonly scores: readonly string[];
  readonly level: string;
}

interface CheckedCategory {
  readonly key: string;
  readonly name: string;
  /** '' with nothing marked in it. */
  readonly earned: string;
  readonly weight: number;
}

export interface CheckedStudent {
  /** "B 82%". '' for none. */
  readonly overall: string;
  readonly competencies: readonly CheckedCompetency[];
  readonly categories: readonly CheckedCategory[];
  /** "B 82%", or '' for none. */
  readonly course: string;
}

export interface LetterChange {
  readonly id: StudentId;
  readonly name: string;
  readonly from: string;
  readonly to: string;
}

/** With the scale in place of the class's own. Null for the class as it is. */
function gradesUnder(classId: ClassId, scale: Scale | null): Grades | null {
  const grades = classGrades(classId, null);
  if (!grades || !scale) return grades;
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a scale as the class keeps it is plain data
  return grades.as({}, { scale: scaleFrom(stored(scale) as Json) });
}

const competenciesOf = (classId: ClassId, grades: Grades, student: StudentId): readonly CheckedCompetency[] =>
  layer()
    .things.list(classId, 'competency')
    .map(competency => ({
      key: competency.id,
      code: competency.code || shortHeadingOf(competency),
      scores: grades.countedEvidence(student, competency.id).map(({ value }) => stepText(value)),
      level: levelText(grades.of, grades.competency(student, competency.id)),
    }));

const categoriesOf = (classId: ClassId, grades: Grades, student: StudentId): CheckedStudent['categories'] =>
  readPercentSetup(classId).categories.map(({ id, name, weight, mode }) => {
    const its = grades.work.filter(({ category }) => category === id);
    const percent = grades.percentOf(student, its, mode);
    return { key: id, name, earned: percent === null ? '' : `${grades.shown(percent)}%`, weight };
  });

export function checkStudent(classId: ClassId, studentId: StudentId, scale: Scale | null): CheckedStudent {
  const grades = gradesUnder(classId, scale);
  if (!grades) return { overall: '', competencies: [], categories: [], course: '' };
  const hasCourse = grades.of.style !== 'proficiency';
  const { letter, percent } = grades.course(studentId);
  return {
    overall: overallShown(grades, studentId).text,
    competencies: competenciesOf(classId, grades, studentId),
    categories: hasCourse ? categoriesOf(classId, grades, studentId) : [],
    course: hasCourse && percent !== null ? `${letter} ${percent}%` : '',
  };
}

/** The student's overall as saved, to say what it was. */
export const readOverallNow = kept((classId: ClassId, studentId: StudentId): string => {
  const grades = classGrades(classId, null);
  return grades ? overallShown(grades, studentId).text : '';
});

/** The students whose letter a scale not saved would change, by last name. None in a Proficiency class. */
export function lettersThatChange(classId: ClassId, scale: Scale): readonly LetterChange[] {
  const [was, now] = [gradesUnder(classId, null), gradesUnder(classId, scale)];
  if (!was || !now || was.of.style === 'proficiency') return [];
  return readStudents(classId, 'lastName').flatMap(({ id, firstName, lastName }) => {
    const [from, to] = [was.course(id).letter, now.course(id).letter];
    return from === to ? [] : [{ id, name: `${firstName} ${lastName}`.trim(), from: from ?? '—', to: to ?? '—' }];
  });
}
