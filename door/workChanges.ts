// Changing an assessment from a list: one field, on one piece or many, with the way to put each back. A change that moves
// grades asks first (gradeQuestions.ts). Its dates and Late Work are in workDates.ts, and its order in workOrder.ts.
import type { Fields } from '../layer/fields.ts';
import { editsOf } from '../layer/things.ts';
import { may } from './access.ts';
import type { GradeQuestion } from './gradeQuestions.ts';
import { askChange } from './gradeQuestions.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { toCategoryId, toModuleId } from './ids.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';

export { factorStepped, factorTyped } from '../data-api/workRules.ts';

/** sends: what students send. The rest are the piece's own; its due date is
 * workDates.ts's. */
export type WorkField = 'title' | 'module' | 'category' | 'assigned' | 'factor' | 'sends';

/** What students send for a piece. */
export type Sends = 'nothing' | 'photos' | 'photos_files';

type Work = Fields<'assessment'>;

const sendsIn = ({ takes }: Pick<Work, 'takes'>): Sends =>
  !takes.length ? 'nothing' : takes.includes('files') ? 'photos_files' : 'photos';

export const sendsOn = (classId: ClassId, id: AssessmentId): Sends =>
  sendsIn(layer().work.read(classId, id) ?? { takes: [] });

/** The kinds of work it takes: writing with photos when it took none, and Files put in or left out. */
function takesFor({ takes }: Work, sends: string): readonly string[] {
  if (sends === 'nothing') return [];
  const others = takes.length ? takes.filter(kind => kind !== 'files') : ['photos', 'writing'];
  if (sends === 'photos') return others.length ? others : ['photos'];
  return ['photos', 'files', 'writing', 'recording', 'link'].filter(kind => kind === 'files' || others.includes(kind));
}

function valueOf(work: Work, field: WorkField): string {
  if (field === 'title') return work.title;
  if (field === 'module') return work.unit ?? '';
  if (field === 'category') return work.category ?? '';
  if (field === 'assigned') return work.assigned;
  return field === 'factor' ? String(work.factor) : sendsIn(work);
}

function written(work: Work, field: WorkField, value: string): Partial<Work> {
  switch (field) {
    case 'title':
      return { title: value };
    case 'module':
      return { unit: value ? toModuleId(value) : null };
    case 'category':
      return { category: value ? toCategoryId(value) : null };
    case 'assigned':
      return { assigned: value };
    case 'factor':
      return { factor: Number(value) };
    case 'sends':
      return { takes: takesFor(work, value), ...(work.way === 'alone' && { groupWork: 'each' }) };
  }
}

/** Whether a value can be saved in this field: a title, a date assigned and a Factor can't be emptied. */
const canBe = (field: WorkField, value: string): boolean =>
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
  const edits = ids.flatMap(id => {
    const work = layer().work.read(classId, id);
    return !work || valueOf(work, field) === value ? [] : editsOf('assessment', id, written(work, field, value));
  });
  if (!edits.length) return null;
  return keepPress({ classId, cell: null, isApart: true }, [layer().changes.add(classId, edits)]);
}
