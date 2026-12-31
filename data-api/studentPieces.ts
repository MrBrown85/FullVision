// One student's work over the year so far, a line for each assessment: its score as they read it, its status, and where
// the missing work leaves their grade. Grades not returned yet are among them: this is the teacher's page.
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { NONE as NO_LEVEL, percentText, pointsText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { levelOf } from './competencyLevels.ts';
import { readCellShown } from './grades.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from './ids.ts';
import { outlookOf } from './outlook.ts';
import { layer } from './parts.ts';
import { workStateOf } from './waiting.ts';

export type PieceStatus = 'missing' | 'excused' | 'late';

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

const outlookIn = kept((classId: ClassId, studentId: StudentId) => {
  const grades = classGrades(classId);
  return grades && outlookOf(grades, studentId);
});

function letterOf(grades: Grades | null | undefined, student: StudentId): CourseLetter | null {
  if (!grades || grades.of.style === 'proficiency') return null;
  const { letter, percent } = grades.course(student);
  return percent === null ? null : { letter: letter ?? '', percent: `${percent}%`, value: percent };
}

/** Nothing has come in, though nobody marked it Missing: work students send here, or a quiz. Of other work there is no
    telling. */
function isNotIn(classId: ClassId, student: StudentId, work: AssessmentId): boolean {
  if (workStateOf(classId, student, work) === 'notIn') return true;
  const isQuiz = Boolean(layer().work.read(classId, work)?.quiz);
  return (
    isQuiz &&
    !layer()
      .tries.of(classId, { student, work })
      .some(({ sentAt }) => sentAt)
  );
}

const NONE: StudentOutlook = {
  now: null,
  level: { value: 0, level: 0, text: NO_LEVEL, word: '' },
  showsLevel: false,
  withAll: null,
  isThin: false,
  assigned: 0,
  assessed: 0,
  missing: 0,
  handedIn: 0,
};

export const readOutlook = kept((classId: ClassId, studentId: StudentId): StudentOutlook => {
  const [grades, outlook] = [classGrades(classId), outlookIn(classId, studentId)];
  if (!grades || !outlook) return NONE;
  const { assigned, missing, marked, isThin, ifIn } = outlook;
  const now = letterOf(grades, studentId);
  const withAll = letterOf(ifIn?.all, studentId);
  const waiting = assigned.filter(piece => !marked.includes(piece) && !missing.includes(piece));
  const notIn = waiting.filter(
    piece => grades.mark(studentId, piece).status !== 'late' && isNotIn(classId, studentId, piece.id),
  );
  return {
    now,
    level: levelOf(classId, grades.overall(studentId)),
    showsLevel: grades.of.style !== 'letter',
    withAll: now && withAll && { ...withAll, cost: Math.round(withAll.value - now.value) },
    isThin,
    assigned: assigned.length,
    assessed: marked.length,
    missing: missing.length,
    handedIn: assigned.length - missing.length - notIn.length,
  };
});

type Scored = Pick<StudentPiece, 'isScored' | 'score' | 'points' | 'level'>;

/** The score as the student reads it: points as a percent with the points under it. */
function scoreOf(classId: ClassId, grades: Grades, student: StudentId, piece: Piece): Scored {
  const cell = cellOf(grades, student, piece);
  if (cell.kind === 'points') {
    const outOf = cell.outOf ?? (piece.outOf || 100);
    const points = `${pointsText(cell.points)} / ${pointsText(outOf)}`;
    return { isScored: true, score: percentText(pointsPercent(cell.points, outOf)), points, level: cell.level };
  }
  const { kind, text } = readCellShown(classId, student, piece.id);
  const isScored = ['level', 'complete', 'incomplete', 'dibels'].includes(kind);
  return { isScored, score: isScored ? text : '', points: '', level: cell.kind === 'level' ? cell.level : 0 };
}

/** The competencies each piece gave a score on, in the learning map's order. */
function scoredOn(grades: Grades, student: StudentId): ReadonlyMap<AssessmentId, readonly CompetencyId[]> {
  const on = new Map<AssessmentId, readonly CompetencyId[]>();
  for (const { id } of grades.of.competencies)
    for (const work of new Set(grades.evidence(student, id).map(({ piece }) => piece.id)))
      on.set(work, [...(on.get(work) ?? []), id]);
  return on;
}

/** '' in a class with no categories. */
function categoryOf(classId: ClassId, { category }: Piece): string {
  const { things } = layer();
  const its = category && things.read(classId, 'category', category)?.name;
  return its || (things.list(classId, 'category').length ? 'No Category' : '');
}

/** In the class's own order. */
export const readPieces = kept((classId: ClassId, studentId: StudentId): readonly StudentPiece[] => {
  const [grades, outlook] = [classGrades(classId), outlookIn(classId, studentId)];
  if (!grades || !outlook) return [];
  const counting = new Set(outlook.assigned.map(({ id }) => id));
  const scored = scoredOn(grades, studentId);
  return layer()
    .work.list(classId)
    .flatMap(({ id, title, description, assigned, due }) => {
      const piece = grades.of.work.find(each => each.id === id && !each.isDraft);
      if (!piece) return [];
      const { status } = grades.mark(studentId, piece);
      return {
        id,
        title,
        description,
        date: assigned,
        due: due ?? '',
        wasDue: due || assigned,
        status,
        ...scoreOf(classId, grades, studentId, piece),
        counts: counting.has(id),
        gain: outlook.ifIn?.gains.get(id) ?? 0,
        category: categoryOf(classId, piece),
        competencyIds: scored.get(id) ?? [],
      };
    });
});
