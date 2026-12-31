// One student's missing work and where it leads: the card on their name and their own page both say it.
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import { isCounted } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import type { AssessmentId, StudentId } from './ids.ts';

/** A grade guessed from less of the work than this misleads. */
const THIN = 1 / 3;

interface Work {
  /** What counts toward this student's grade. */
  readonly assigned: readonly Piece[];
  readonly missing: readonly Piece[];
  readonly marked: readonly Piece[];
}
interface Outlook extends Work {
  /** Work is missing, and too little is graded to say where the grade is headed. */
  readonly isThin: boolean;
  /** The grades with every missing piece in, and what each adds by itself, in whole points of the course %. Null where that
      can't be told or raises nothing, and in a Proficiency class, where missing work lowers nothing. */
  readonly ifIn: { readonly all: Grades; readonly gains: ReadonlyMap<AssessmentId, number> } | null;
}

function workOf(grades: Grades, student: StudentId): Work {
  const counted = grades.work.filter(piece => piece.scoring !== 'reading' && isCounted(piece, grades.of));
  const statusOf = (piece: Piece) => grades.mark(student, piece).status;
  const assigned = counted.filter(piece => statusOf(piece) !== 'excused');
  const missing = assigned.filter(piece => statusOf(piece) === 'missing');
  const marked = assigned.filter(piece => !['none', 'missing'].includes(cellOf(grades, student, piece).kind));
  return { assigned, missing, marked };
}

function ifHandedIn(grades: Grades, student: StudentId, missing: readonly Piece[]): Outlook['ifIn'] {
  if (grades.of.style === 'proficiency') return null;
  const now = grades.course(student).percent;
  const all = grades.as({ leftOut: () => true });
  const withAll = all.course(student).percent;
  if (now === null || withAll === null || withAll <= now) return null;
  const gains = new Map(
    missing.map(({ id }) => {
      const one = grades.as({ leftOut: (_, work) => work === id }).course(student).percent;
      return [id, one === null ? 0 : Math.max(0, Math.round(one - now))];
    }),
  );
  return { all, gains };
}

export function outlookOf(grades: Grades, student: StudentId): Outlook {
  const work = workOf(grades, student);
  const { assigned, missing, marked } = work;
  const isThin = missing.length > 0 && marked.length / assigned.length < THIN;
  return { ...work, isThin, ifIn: missing.length && !isThin ? ifHandedIn(grades, student, missing) : null };
}
