// Class Actions: archiving a class and copying it. backup.ts saves one as a file.
import { normalizeCourseBlock } from '../shared/data-courses-terms.ts';
import { may } from './access.ts';
import { classEdits, saveEdits } from './asIf.ts';
import type { ClassId } from './ids.ts';
import type { NewClassAnswer } from './makeClass.ts';
import { makeOnce, needsConnection, refusedClass } from './makeClass.ts';
import { copyOfRows, rowsOf } from './mapRows.ts';
import { openClass, openClassId } from './open.ts';
import { layer } from './parts.ts';

/** Its students and grades stay as they are. Archiving the open class opens the first one in use. False when it was
    refused. */
export async function setArchived(classId: ClassId, archived: boolean): Promise<boolean> {
  const wasOpen = openClassId() === classId;
  if (!saveEdits(classId, classEdits(classId, { isArchived: archived }))) return false;
  const next = layer()
    .classes.read()
    .find(({ id, isArchived }) => id !== classId && !isArchived);
  if (archived && wasOpen && next) await openClass(next.id);
  return true;
}

/** What students may see and do: off in a copy, until the teacher turns each on. */
const OFF = { studentPage: false, sendWork: false, reflect: false, showOverall: false };

/** As the class is now, less the terms (their dates are one school year's) and what is OFF. The copy of an archived class is
    one in use. */
function copyOf(classId: ClassId, block: string) {
  const { things } = layer();
  const own = things.read(classId, 'class', classId);
  const { id: _its, terms: _terms, cardsWorkUntil: _until, ...settings } = own ?? { name: '' };
  return {
    own: {
      ...settings,
      block: block || null,
      name: block ? settings.name : `${settings.name} (Copy)`,
      ...OFF,
      isArchived: false,
    },
    categories: things.list(classId, 'category').map(({ name, weight, counting }) => ({ name, weight, counting })),
    map: copyOfRows(rowsOf(classId)),
  };
}

/** Duplicate: its settings, curriculum and categories, and no students, assessments or rubrics. */
export function duplicateClass(classId: ClassId, block: string): Promise<NewClassAnswer> {
  if (!may(classId, 'manage')) return Promise.resolve(refusedClass('not allowed'));
  if (needsConnection()) return Promise.resolve(refusedClass('needs connection'));
  if (!layer().things.read(classId, 'class', classId)) return Promise.resolve(refusedClass('not loaded'));
  const wanted = normalizeCourseBlock(block);
  return makeOnce(`copy|${classId}|${wanted}`, () => copyOf(classId, wanted));
}
