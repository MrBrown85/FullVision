// What of a piece of work moves grades when it changes: how much of its category it is, whether its category counts, and
// which reports its day puts it in.
import type { GradedClass, Piece } from '../layer/grades/graded-class.ts';
import { isCounted } from '../layer/grades/graded-class.ts';
import { sharesOfCategory } from '../layer/grades/worth.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, CategoryId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** The class as the grade code has it, and the piece in it, a Draft too. */
export function gradedPiece(
  classId: ClassId,
  id: AssessmentId,
): { readonly of: GradedClass; readonly piece: Piece } | null {
  const of = classGrades(classId)?.of;
  const piece = of?.work.find(each => each.id === id);
  return of && piece ? { of, piece } : null;
}

/** "≈ 12%" of its category. '' when it has no share. */
export function shareText(of: GradedClass, piece: Piece): string {
  const own = sharesOfCategory(of, piece)?.[0];
  if (!own) return '';
  const percent = own.share * 100;
  if (!(percent > 0)) return '0%';
  if (percent < 0.5) return '< 1%';
  const whole = Math.round(percent);
  return `${Math.abs(percent - whole) > 1e-9 ? '≈ ' : ''}${whole}%`;
}

/** Whether work in this category counts toward grades. Null: in none. */
export function countsIn(classId: ClassId, category: CategoryId | null): boolean {
  const of = classGrades(classId)?.of;
  return !of || isCounted({ category }, of);
}

/** The first term whose end a move from one day to another crosses, and whether the work leaves its report. Work with no
    day is in every report: given one after a term's end, it leaves that term's. */
export function termCrossed(
  classId: ClassId,
  from: string,
  to: string,
): { readonly name: string; readonly isOut: boolean } | null {
  const isIn = (day: string, ends: string): boolean => !day || day <= ends;
  const terms = layer().things.read(classId, 'class', classId)?.terms ?? [];
  const crossed = terms.find(({ ends }) => ends && isIn(from, ends) !== isIn(to, ends));
  return crossed ? { name: crossed.name || 'the term', isOut: !isIn(to, crossed.ends) } : null;
}
