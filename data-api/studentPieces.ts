// One student's work over the year so far, a line for each assessment: its score as they read it, its status, and where
// the missing work leaves their grade. shared/student-card.ts and shared/calc.ts work out every figure. Grades not
// returned yet are among them: this is the teacher's page.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { entriesOn, levelOf } from './competencyLevels.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { toAssessmentId, toCompetencyId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  courseGradeMode,
  formatPointsPercent,
  getOverallProficiency,
  pieceTotal,
  roundLevel,
} from '../shared/calc.ts';
import { formatPoints } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getAssessmentCategoryName, showsCategoryBadge } from '../shared/data-categories.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { GraderWork } from '../shared/grader.ts';
import { studentOutlook } from '../shared/student-card.ts';
import { readQuiz } from './quizzes.ts';

export type PieceStatus = 'missing' | 'excused' | 'late';
const STATUSES: Readonly<Record<string, PieceStatus>> = { NS: 'missing', EXC: 'excused', LATE: 'late' };

export interface StudentPiece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly description: string;
  /** Days as "2026-10-16", '' when not set. `wasDue` is the due day, or with none the day of the work. */
  readonly date: string;
  readonly due: string;
  readonly wasDue: string;
  readonly status: PieceStatus | null;
  /** It has a score, whatever its status. */
  readonly isScored: boolean;
  /** "81%", "3+", "✓". '' with no score. */
  readonly score: string;
  /** "65 / 80", for points. */
  readonly points: string;
  readonly level: number;
  /** It counts toward the grade: not work whose category is worth nothing. */
  readonly counts: boolean;
  /** The percent handing it in adds, once it is missing. 0 when that can't be told. */
  readonly gain: number;
  /** '' in a class with no categories. */
  readonly category: string;
  /** The competencies it gave a score on. */
  readonly competencyIds: readonly CompetencyId[];
}

/** "B" and "78%". */
export interface CourseLetter {
  readonly letter: string;
  readonly percent: string;
  /** The percent itself, to place it on a chart. */
  readonly value: number;
}

export interface StudentOutlook {
  /** Null in a Proficiency class, and with nothing to give one. */
  readonly now: CourseLetter | null;
  readonly level: CompetencyLevel;
  /** A Letter class shows no level. */
  readonly showsLevel: boolean;
  /** The grade with all the missing work in, when that would raise it, and how much less it is now, in percent. */
  readonly withAll: (CourseLetter & { readonly cost: number }) | null;
  /** Work is missing, and too little is assessed to say where the grade is headed. */
  readonly isThin: boolean;
  readonly assigned: number;
  readonly assessed: number;
  readonly missing: number;
  /** Those assigned, less the missing and any it is known that nothing has come in for. */
  readonly handedIn: number;
}

function letterOf(value: unknown): CourseLetter | null {
  const { S, R } = fieldsOf(value);
  const percent = numberOf(R);
  return percent === null ? null : { letter: textOf(S), percent: `${percent}%`, value: percent };
}

const idsIn = (pieces: unknown): readonly string[] => listOf(pieces).map(piece => textOf(fieldsOf(piece)['id']));

/** Nothing has come in, though nobody marked it Missing: work students send here, or a quiz. Of other work there is no
    telling. */
function isNotIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): boolean {
  if (GraderWork.workStateOf(classId, assessmentId, studentId) === 'notin') return true;
  const own = readQuiz(classId, assessmentId)?.students.find(({ id }) => id === studentId);
  return own?.tries.length === 0;
}

/** Nothing on this page looks at one report: it is the year so far. */
const outlookOf = kept((classId: ClassId, studentId: StudentId) => {
  const pieces = listOf(getAssignedAssessments(classId)).map(fieldsOf);
  const outlook = studentOutlook(classId, studentId, handBack(pieces));
  const { proj, gains, statusOf, dueOf } = outlook;
  const known = new Set([...idsIn(outlook.marked), ...idsIn(outlook.missing)]);
  const notIn = listOf(outlook.assigned).filter(piece => {
    const id = textOf(fieldsOf(piece)['id']);
    return !known.has(id) && statusOf(handBack(piece)) !== 'LATE' && isNotIn(classId, studentId, toAssessmentId(id));
  });
  return {
    now: letterOf(outlook.lg),
    withAll: letterOf(proj?.lg),
    cost: proj?.cost ?? 0,
    isThin: outlook.thin,
    handedIn: outlook.handedIn - notIn.length,
    assigned: idsIn(outlook.assigned),
    assessed: idsIn(outlook.marked),
    missing: idsIn(outlook.missing),
    pieces: pieces.map(piece => {
      const [id, status] = [textOf(piece['id']), STATUSES[textOf(statusOf(handBack(piece)))] ?? null];
      const gain = status === 'missing' && proj ? (numberOf(gains[id]) ?? 0) : 0;
      return { id, piece, status, gain, wasDue: textOf(dueOf(handBack(piece))).slice(0, 10) };
    }),
  };
});

export const readOutlook = kept((classId: ClassId, studentId: StudentId): StudentOutlook => {
  const { now, withAll, cost, isThin, assigned, assessed, missing, handedIn } = outlookOf(classId, studentId);
  return {
    now,
    level: levelOf(classId, getOverallProficiency(classId, studentId)),
    showsLevel: courseGradeMode(classId) !== 'letter',
    withAll: withAll && { ...withAll, cost },
    isThin,
    assigned: assigned.length,
    assessed: assessed.length,
    missing: missing.length,
    handedIn,
  };
});

/** The score as the student reads it: points as a percent with the points under it. */
function scoreOf(classId: ClassId, studentId: StudentId, piece: Fields) {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
  const kind = oneOf(cell['kind'], ['points', 'level', 'complete', 'dibels']);
  if (!kind) return { isScored: false, score: '', points: '', level: 0 };
  const value = numberOf(cell['level']) ?? 0;
  const level = value > 0 ? roundLevel(value) : 0;
  if (kind !== 'points') return { isScored: true, score: textOf(cell['text']), points: '', level };
  const outOf = numberOf(cell['outOf']) || numberOf(pieceTotal(piece)) || 100;
  const points = numberOf(cell['value']) ?? 0;
  return {
    isScored: true,
    score: formatPointsPercent(points, outOf),
    points: `${formatPoints(points)} / ${formatPoints(outOf)}`,
    level,
  };
}

/** The competencies each piece gave a score on. */
function scoredOn(classId: ClassId, studentId: StudentId): ReadonlyMap<string, readonly CompetencyId[]> {
  const on = new Map<string, readonly CompetencyId[]>();
  for (const section of listOf(getSections(classId)).map(fieldsOf)) {
    const line = textOf(fieldsOf(listOf(section['tags'])[0])['id']);
    const pieces = line ? entriesOn(classId, studentId, line).map(entry => textOf(entry['assessmentId'])) : [];
    for (const id of new Set(pieces)) on.set(id, [...(on.get(id) ?? []), toCompetencyId(section['id'])]);
  }
  return on;
}

/** In the class's own order. */
export const readPieces = kept((classId: ClassId, studentId: StudentId): readonly StudentPiece[] => {
  const { pieces, assigned, missing } = outlookOf(classId, studentId);
  const counting = new Set([...assigned, ...missing]);
  const scored = scoredOn(classId, studentId);
  return pieces.map(({ id, piece, status, gain, wasDue }) => ({
    id: toAssessmentId(id),
    title: textOf(piece['title']),
    description: textOf(piece['description']),
    date: textOf(piece['date']).slice(0, 10),
    due: textOf(piece['dueDate']).slice(0, 10),
    wasDue,
    status,
    ...scoreOf(classId, studentId, piece),
    counts: counting.has(id),
    gain,
    category: showsCategoryBadge(classId, handBack(piece))
      ? textOf(getAssessmentCategoryName(classId, handBack(piece)))
      : '',
    competencyIds: scored.get(id) ?? [],
  }));
});
