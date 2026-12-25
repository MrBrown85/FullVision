// What the top of the Dashboard says of a class's marks: its average with the level's word, how it has moved and spread,
// what is Missing or Late, and how far along the next report is.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readToday } from './classObservations.ts';
import { readTerms } from './classes.ts';
import type { Band } from './classColumns.ts';
import { toBands } from './classColumns.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { classGradeChange, classGradeDistribution, levelWord } from '../shared/calc.ts';
import { getReportingTerms } from '../shared/data-courses-terms.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { reportingTermReportNames } from '../shared/reporting-term-presets.ts';
import { readAssessments } from './assessments.ts';
import { readClassOverall } from './overall.ts';
import { readComments } from './reportComments.ts';
import { everyone } from './students.ts';

export interface ClassGrade extends Shown {
  /** "Proficient". '' in a Letter class, and with no grades yet. */
  readonly word: string;
}

/** The class's average in its grading style. */
export const readClassGrade = kept((classId: ClassId): ClassGrade => {
  const shown = readClassOverall(classId);
  return { ...shown, word: textOf(levelWord(classId, shown.level)) };
});

/** The students at each level, or at each letter in a Letter class, the highest first. */
export const readGradeBands = kept((classId: ClassId): readonly Band[] =>
  toBands(
    classGradeDistribution(
      classId,
      everyone(classId).map(({ id }) => id),
    ),
  ),
);

/** The class's average against the last report's. */
export interface GradeChange {
  /** "▲ 0.3". */
  readonly text: string;
  readonly isUp: boolean;
  /** "Report 1". */
  readonly since: string;
}

/** Null with no report ended, no grades to set side by side, or nothing changed. */
export const readGradeChange = kept((classId: ClassId): GradeChange | null => {
  const ids = everyone(classId).map(({ id }) => id);
  const { text, dir, since } = fieldsOf(classGradeChange(classId, ids));
  const way = numberOf(dir) ?? 0;
  return way ? { text: textOf(text), isUp: way > 0, since: textOf(since) } : null;
});

/** The class's first report that hasn't ended, else its last. */
export interface NextReport {
  /** In the school's words, on a school's dates. */
  readonly name: string;
  /** YYYY-MM-DD, '' when not set. */
  readonly ends: string;
  readonly hasEnded: boolean;
  /** Students whose comment is approved. */
  readonly ready: number;
}

/** Null with no terms set. */
export const readNextReport = kept((classId: ClassId): NextReport | null => {
  const terms = readTerms(classId);
  const next = terms.find(({ ends }) => ends >= readToday(classId));
  const term = next ?? terms.at(-1);
  if (!term) return null;
  const names = listOf(reportingTermReportNames(getReportingTerms(classId)));
  return {
    name: textOf(names[terms.indexOf(term)]) || term.name || `Report ${term.number}`,
    ends: term.ends,
    hasEnded: !next,
    ready: readComments(classId, term.number).filter(({ isApproved }) => isApproved).length,
  };
});

/** Work marked Missing or Late, one for each student and assessment. */
export interface MissingLate {
  readonly missing: number;
  readonly late: number;
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

/** Only what a teacher marked: a cell left empty past its due day is neither. */
export const readMissingLate = kept((classId: ClassId): MissingLate => {
  const students = everyone(classId);
  const marked = readAssessments(classId).flatMap(({ id: assessmentId }) =>
    students.flatMap(({ id: studentId }) => {
      const status: unknown = getAssignmentStatus(classId, studentId, assessmentId);
      return status === 'NS' || status === 'LATE' ? [{ studentId, assessmentId, isLate: status === 'LATE' }] : [];
    }),
  );
  const late = marked.filter(({ isLate }) => isLate).length;
  return {
    missing: marked.length - late,
    late,
    students: [...new Set(marked.map(({ studentId }) => studentId))],
    assessments: [...new Set(marked.map(({ assessmentId }) => assessmentId))],
  };
});
