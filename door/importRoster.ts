// Import Roster: saving what a teacher ticked in a class list, and taking back the students it added.
import type { RosterChange, RosterImport } from '../data-api/importRoster.ts';
import { isHere } from '../layer/things.ts';
import { may } from './access.ts';
import { readCards } from './cards.ts';
import { readStudentDetails, saveStudentDetails } from './classStudents.ts';
import { newRow } from './enrolment.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export type * from '../data-api/importRoster.ts';

function saveChange(classId: ClassId, { id, details, codes }: RosterChange): void {
  const was = readStudentDetails(classId, id);
  if (was) saveStudentDetails(classId, id, { ...was, ...details, codes: [...new Set([...was.codes, ...codes])] }, was);
}

/** The new students' ids, in the order they were given. Null when nothing was saved. */
export function saveImport(classId: ClassId, wanted: RosterImport): readonly StudentId[] | null {
  if (!may(classId, 'manage')) return null;
  const { students } = layer();
  const added = wanted.added.length ? students.add(classId, wanted.added.map(newRow)) : { ids: [] };
  if (!added) return null;
  for (const change of wanted.changed) saveChange(classId, change);
  if (wanted.returned.length) students.reEnrol(classId, wanted.returned);
  if (wanted.withdrawn.length) students.withdraw(classId, wanted.withdrawn);
  return added.ids;
}

/** Whether anything but their place in the class is kept of a student: a mark, a note, work they sent. */
function hasRecords(classId: ClassId, id: StudentId): boolean {
  const { changes, students } = layer();
  const its = students.list(classId).find(each => each.id === id);
  if (its?.note || its?.isFlagged) return true;
  return changes.keys(classId).some(key => {
    const kept = changes.read(classId, key);
    if (key.startsWith(`${id}/`)) return Object.keys(kept.parts).length > 0;
    return !key.startsWith('sticker/') && kept.parts['student/']?.put === id && isHere(kept);
  });
}

/** Takes the students an import added out of the class, except any with work or a card in hand. Withdrawing keeps them
 * where Re-enrol is. Answers with the ids that stayed. */
export async function undoImport(classId: ClassId, added: readonly StudentId[]): Promise<readonly StudentId[]> {
  if (!may(classId, 'manage')) return added;
  const cards = (await readCards(classId)) ?? [];
  const holders = new Set(cards.filter(({ printed, opened }) => printed || opened).map(({ studentId }) => studentId));
  const stay = added.filter(id => holders.has(id) || hasRecords(classId, id));
  const go = added.filter(id => !stay.includes(id));
  if (go.length) layer().students.withdraw(classId, go);
  return stay;
}
