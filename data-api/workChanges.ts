// Changing an assessment from a list: one field, on one piece or many, with the way to put each back. A change that moves
// grades asks first (gradeQuestions.ts). Its dates and Late Work are in workDates.ts, and its order in workOrder.ts.
import { may } from './access.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { GradeQuestion } from './gradeQuestions.ts';
import { askChange, assignedOn, categoryOn, piecesFor } from './gradeQuestions.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import './layer.ts';
import { getAssessmentWeight } from '../shared/calc.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getAssessmentStudentWork, saveAssessmentStudentWork } from '../shared/data-student-work.ts';
import { remember } from './undo.ts';

type Fields = Readonly<Record<string, unknown>>;

/** sends: what students send. The rest are the piece's own; its due date is
 * workDates.ts's. */
export type WorkField = 'title' | 'module' | 'category' | 'assigned' | 'factor' | 'sends';

/** What students send for a piece. */
export type Sends = 'nothing' | 'photos' | 'photos_files';
const SENDS = ['nothing', 'photos', 'photos_files'] as const;

export const sendsOn = (classId: ClassId, id: AssessmentId): Sends =>
  oneOf(fieldsOf(getAssessmentStudentWork(classId, id))['students_send'], SENDS) ?? 'nothing';

const MIN_FACTOR = 0.1;
const MAX_FACTOR = 10;
const factorNear = (value: number): number => Math.max(MIN_FACTOR, Math.min(MAX_FACTOR, Math.round(value * 10) / 10));

/** A typed Factor, to one decimal from 0.1 to 10. Null when it isn't a number over 0. */
export function factorTyped(text: string): number | null {
  const value = Number(text.trim() || NaN);
  return Number.isFinite(value) && value > 0 ? factorNear(value) : null;
}

/** One press of − or + from a Factor. */
export const factorStepped = (from: number, by: -1 | 1): number => factorNear(from + by * 0.5);

function valueOf(classId: ClassId, piece: Fields, field: WorkField): string {
  if (field === 'title') return textOf(piece['title']);
  if (field === 'module') return textOf(piece['moduleId']);
  if (field === 'category') return categoryOn(piece);
  if (field === 'assigned') return assignedOn(piece);
  if (field === 'factor') return String(getAssessmentWeight(piece));
  const id = piecesId(classId, piece);
  return id ? sendsOn(classId, id) : 'nothing';
}

const piecesId = (classId: ClassId, piece: Fields): AssessmentId | null =>
  idsOf(classId).find(id => id === piece['id']) ?? null;
const idsOf = (classId: ClassId): readonly AssessmentId[] =>
  listOf(getAssessments(classId)).flatMap(row => {
    const { id } = fieldsOf(row);
    return isId(id) ? [id] : [];
  });
const isId = (id: unknown): id is AssessmentId => typeof id === 'string' && id !== '';

/** As the form writes each one. */
function written(field: Exclude<WorkField, 'sends'>, value: string): Fields {
  switch (field) {
    case 'title':
      return { title: value };
    case 'module':
      return { moduleId: value || undefined };
    case 'category':
      return { categoryId: value || undefined, category_id: value || undefined };
    case 'assigned':
      return { date: value, dateAssigned: value };
    case 'factor':
      return { weight: Number(value) === 1 ? undefined : Number(value) };
  }
}

function setSends(classId: ClassId, id: AssessmentId, value: string): void {
  const [piece] = piecesFor(classId, [id]);
  const together = textOf(piece?.['collaboration']);
  const isAlone = !together || together === 'individual';
  saveAssessmentStudentWork(classId, id, {
    ...fieldsOf(getAssessmentStudentWork(classId, id)),
    students_send: value,
    ...(isAlone && { group_work: 'each' }),
  });
}

function write(classId: ClassId, field: WorkField, to: ReadonlyMap<AssessmentId, string>): void {
  if (field === 'sends') {
    for (const [id, value] of to) setSends(classId, id, value);
    return;
  }
  const values = new Map<unknown, string>(to);
  saveAssessments(
    classId,
    listOf(getAssessments(classId)).map(row => {
      const piece = fieldsOf(row);
      const value = values.get(piece['id']);
      return value === undefined ? piece : { ...piece, ...written(field, value) };
    }),
  );
}

/** Whether a value can be saved in this field: a title, a date assigned and a Factor can't be emptied. */
export const canBe = (field: WorkField, value: string): boolean =>
  (field !== 'title' && field !== 'assigned') || value.trim() !== '';

/** What to ask before the change, or null to go ahead. */
export const askBefore = (
  classId: ClassId,
  ids: readonly AssessmentId[],
  field: WorkField,
  value: string,
  isMany: boolean,
): GradeQuestion | null =>
  field === 'factor' || field === 'category' || field === 'assigned'
    ? askChange(classId, ids, field, value, isMany)
    : null;

/** Sets one field on each. Answers with the change that puts each back to its own old value, or null when nothing changed.
 * One changed since is left alone. */
export function setOnWork(
  classId: ClassId,
  ids: readonly AssessmentId[],
  field: WorkField,
  value: string,
): ChangeId | null {
  if (!may(classId, 'edit') || !canBe(field, value)) return null;
  const read = (id: AssessmentId) => {
    const [piece] = piecesFor(classId, [id]);
    return piece ? valueOf(classId, piece, field) : null;
  };
  const was = new Map(
    ids.flatMap(id => (read(id) === null || read(id) === value ? [] : [[id, read(id) ?? ''] as const])),
  );
  if (!was.size) return null;
  write(classId, field, new Map([...was.keys()].map(id => [id, value])));
  const standing = () => new Map([...was].filter(([id]) => read(id) === value));
  return remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => may(classId, 'edit') && standing().size > 0,
    takeBack: () => {
      write(classId, field, standing());
      return () => setOnWork(classId, [...was.keys()], field, value) !== null;
    },
  });
}
