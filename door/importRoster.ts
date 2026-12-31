// Import Roster: saving what a teacher ticked in a class list, and taking back the students it added.
import { withFirstName } from '../layer/students.ts';
import { isHere } from '../layer/things.ts';
import { may } from './access.ts';
import { readCards } from './cards.ts';
import { readStudentDetails, saveStudentDetails } from './classStudents.ts';
import type { NewStudent } from './enrolment.ts';
import { newRow } from './enrolment.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

/** What the file changes about a student already in the class. A detail it doesn't have is not here. */
export interface RosterChange {
  readonly id: StudentId;
  readonly details: Readonly<
    Partial<Record<'firstName' | 'lastName' | 'preferred' | 'pronouns' | 'number' | 'born', string>>
  >;
  /** Added to those they have. */
  readonly codes: readonly string[];
}

export interface RosterImport {
  readonly added: readonly NewStudent[];
  readonly changed: readonly RosterChange[];
  /** Withdrawn ones who come back, with every score. */
  readonly returned: readonly StudentId[];
  readonly withdrawn: readonly StudentId[];
}

function saveChange(classId: ClassId, { id, details, codes }: RosterChange): void {
  const was = readStudentDetails(classId, id);
  if (!was) return;
  // A list with no first name for them takes none away.
  const now = { ...was, ...details, firstName: details.firstName?.trim() || was.firstName };
  saveStudentDetails(classId, id, { ...now, codes: [...new Set([...was.codes, ...codes])] }, was);
}

/** The new students' ids, in the order they were given. Null when nothing was saved. */
export function saveImport(classId: ClassId, wanted: RosterImport): readonly StudentId[] | null {
  if (!may(classId, 'manage')) return null;
  const { students } = layer();
  const rows = wanted.added.map(student => withFirstName(newRow(student)));
  const added = rows.length ? students.add(classId, rows) : { ids: [] };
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
