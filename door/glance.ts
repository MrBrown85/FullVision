// What the top of the Dashboard says of a class's marks: its average with the level's word, how it has moved and spread,
// what is Missing or Late, and how far along the next report is.
import { reportBefore } from '../layer/grades/over-time.ts';
import { classBands, classChange } from '../layer/grades/overall.ts';
import { classWord } from '../layer/grades/words.ts';
import { reportingTermReportNames } from '../shared/reporting-term-presets.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import type { Band } from './classColumns.ts';
import { classGrades } from './classGrades.ts';
import { readTerms, readTermShown } from './classes.ts';
import type { ClassId, AssessmentId, StudentId } from './ids.ts';
import { idsIn, readClassOverall } from './overall.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import type { Shown } from './grades.ts';

export interface ClassGrade extends Shown {
  /** "Proficient". '' in a Letter class, and with no grades yet. */
  readonly word: string;
}

/** The class's average against the last report's. */
export interface GradeChange {
  /** "▲ 0.3". */
  readonly text: string;
  readonly isUp: boolean;
  /** "Report 1". */
  readonly since: string;
}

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

/** Work marked Missing or Late, one for each student and assessment. */
export interface MissingLate {
  readonly missing: number;
  readonly late: number;
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

/** The class's average in its grading style. */
export const readClassGrade = kept((classId: ClassId): ClassGrade => {
  const shown = readClassOverall(classId);
  const of = classGrades(classId)?.of;
  return { ...shown, word: of ? classWord(of, shown.level) : '' };
});

/** The students at each level, or at each letter in a Letter class, the highest first. */
export const readGradeBands = kept((classId: ClassId): readonly Band[] => {
  const grades = classGrades(classId);
  return grades
    ? classBands(grades, idsIn(classId)).map(({ text, level, students }) => ({ level, name: text, students }))
    : [];
});

/** Null with no report ended, no grades to set side by side, or nothing changed. */
export const readGradeChange = kept((classId: ClassId): GradeChange | null => {
  const now = classGrades(classId);
  const last = now && reportBefore(now.of, readTermShown(classId));
  const before = last && classGrades(classId, last.ends || null);
  if (!before) return null;
  const change = classChange(now, before, idsIn(classId));
  return change?.dir ? { text: change.text, isUp: change.dir > 0, since: `Report ${last.number}` } : null;
});

/** What a school whose dates these are calls each report. '' for one with no name of its own. */
const reportNames = (classId: ClassId): readonly string[] => {
  const terms = readTerms(classId).map(({ number, name, starts, ends }) => {
    return { ordinal: number, name, starts_on: starts, ends_on: ends };
  });
  return reportingTermReportNames(terms) ?? [];
};

/** Null with no terms set. */
export const readNextReport = kept((classId: ClassId): NextReport | null => {
  const terms = readTerms(classId);
  const today = layer().today(classId);
  const next = terms.find(({ ends }) => ends >= today);
  const term = next ?? terms.at(-1);
  if (!term) return null;
  const { number: report, name, ends } = term;
  const approved = idsIn(classId).filter(student => layer().reports.read(classId, { student, report }).approvedAt);
  return {
    name: reportNames(classId)[terms.indexOf(term)] || name || `Report ${report}`,
    ends,
    hasEnded: !next,
    ready: approved.length,
  };
});

/** Only what a teacher marked: a cell left empty past its due day is neither. */
export const readMissingLate = kept((classId: ClassId): MissingLate => {
  const marked = readAssessments(classId).flatMap(({ id: assessmentId }) =>
    idsIn(classId).flatMap(studentId => {
      const status = markOn({ classId, studentId, assessmentId }).parts['status/']?.put;
      return status === 'missing' || status === 'late' ? [{ studentId, assessmentId, status }] : [];
    }),
  );
  const late = marked.filter(({ status }) => status === 'late').length;
  return {
    missing: marked.length - late,
    late,
    students: [...new Set(marked.map(({ studentId }) => studentId))],
    assessments: [...new Set(marked.map(({ assessmentId }) => assessmentId))],
  };
});
