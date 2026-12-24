// The rows of a part that a teacher can leave off, for one student, whether or not they are off now.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import { readReportSaid } from '../../../data-api/reportSaid.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { choicesOf } from './choices.ts';
import { standingsShown } from './competencies.ts';
import { monthDay } from './dates.ts';
import { listedWork } from './listed.ts';
import type { PartKey } from './partList.ts';
import type { RowRef } from './setup.ts';
import { rowsOff, setRowsOff } from './setup.ts';

export function readRows(
  classId: ClassId,
  studentId: StudentId,
  report: number,
  setup: SavedSetup,
  key: PartKey,
): readonly RowRef[] {
  if (key === 'learner-dimensions')
    return readReportSaid(classId, studentId, report).habits.map(habit => ({ id: habit.key, name: habit.name }));
  const { card } = readReportCard(classId, studentId, report);
  if (!card) return [];
  const { competencies } = choicesOf(setup, card, studentId);
  if (key === 'proficiency') return standingsShown(card, competencies).map(({ id, name }) => ({ id, name }));
  return key === 'assessments' ? card.work.map(({ id, title }) => ({ id, name: title })) : [];
}

export const leaveOff = (
  setup: SavedSetup,
  key: PartKey,
  known: readonly RowRef[],
  row: RowRef,
  isOff: boolean,
  { shown, scope }: { readonly shown: StudentId; readonly scope: StudentId | null },
): SavedSetup => {
  const { byClass, byStudent } = rowsOff(setup, key, known, shown);
  const others = (scope ? byStudent : byClass).filter(({ id }) => id !== row.id);
  return setRowsOff(setup, key, isOff ? [...others, row] : others, scope);
};

/** One piece in Choose Assessments. */
export interface WorkToChoose extends RowRef {
  /** "Oct 15 · Labs" */
  readonly about: string;
  readonly result: string;
  readonly isMissing: boolean;
  readonly isListed: boolean;
  /** Left off at the other setting, which is where it is put back: "Left off for the class". */
  readonly heldOff: 'class' | 'student' | null;
}

const resultOf = ({ status, score, outOf }: ReportCard['work'][number]): string =>
  status === 'missing' ? 'Missing' : status === 'excused' ? 'Excused' : [score, outOf].filter(Boolean).join(' / ');

/** Every piece the list could show, left off or not. */
export function workToChoose(
  card: ReportCard,
  setup: SavedSetup,
  shown: StudentId,
  scope: StudentId | null,
): readonly WorkToChoose[] {
  const { assessments } = choicesOf(setup, card, shown);
  const work = listedWork(card, { ...assessments, leftOff: [] });
  const known = card.work.map(({ id, title }) => ({ id, name: title }));
  const { byClass, byStudent } = rowsOff(setup, 'assessments', known, shown);
  const isIn = (rows: readonly RowRef[], id: string) => rows.some(row => row.id === id);
  const names = new Map(card.categories.map(({ id, name }) => [id, name]));
  return work.map(piece => {
    const [isClass, isStudent] = [isIn(byClass, piece.id), isIn(byStudent, piece.id)];
    return {
      id: piece.id,
      name: piece.title,
      about: [monthDay(piece.day), piece.categoryId && names.get(piece.categoryId)].filter(Boolean).join(' · '),
      result: resultOf(piece),
      isMissing: piece.status === 'missing',
      isListed: !isClass && !isStudent,
      heldOff: scope && isClass ? 'class' : !scope && isStudent ? 'student' : null,
    };
  });
}
