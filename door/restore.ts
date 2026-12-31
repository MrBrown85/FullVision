// Restore Class from Backup: a file Download Class Backup saved becomes a new class. No other class changes. A file today's
// app saved is read too, by today's own rules (shared/backup-restore.ts).
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import { plainText } from '../data-api/commentShown.ts';
import type { ClassFile } from '../layer/backup.ts';
import { editsFromFile, isClassFile } from '../layer/backup.ts';
import type { Edit, Json } from '../layer/change.ts';
import type { Row, Rows } from '../layer/from-rows.ts';
import { editsFromRows } from '../layer/from-rows.ts';
import { withLeftOut } from '../layer/old-file.ts';
import { editsOf } from '../layer/things.ts';
import { withUsualIds } from '../layer/usual-ids.ts';
import { REFLECT_NOT_IN_BACKUP } from './backup.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import { bring } from './open.ts';
import { dayIn, layer } from './parts.ts';
import { keepUnsaved } from './saving.ts';
import { sendNow } from './sending.ts';

/** What a chosen file holds. */
export interface BackupRead {
  /** Why it is no backup, or null. The rest is empty then. */
  readonly problem: string | null;
  readonly name: string;
  readonly students: number;
  readonly assessments: number;
  /** When it was saved. '' when the file doesn't say. */
  readonly saved: string;
  /** False in a file from before November 2026: the class starts as Proficiency. */
  readonly hasSettings: boolean;
}

export interface Restored {
  readonly classId: ClassId;
  /** Whether the server took it. False takes the class away again. Offline it waits, and the class is here meanwhile. */
  readonly sent: Promise<boolean>;
}

const newId = (): string => crypto.randomUUID();

const rules = async () => (await import('../shared/backup-restore.ts')).FVBackupRestore;

const NONE: BackupRead = { problem: null, name: '', students: 0, assessments: 0, saved: '', hasSettings: false };

/** A file this app saved, or null. */
function ownFile(text: string): ClassFile | null {
  try {
    const file: unknown = JSON.parse(text);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- isClassFile looks, and the server refuses what can't be
    return isClassFile(file as Json) ? (file as ClassFile) : null;
  } catch {
    return null;
  }
}

export async function readBackup(text: string): Promise<BackupRead> {
  const own = ownFile(text);
  if (own) {
    const count = (kind: string): number => own.things.filter(({ thing }) => thing === kind).length;
    const { name, savedAt } = fieldsOf(own);
    return {
      ...NONE,
      name: textOf(name),
      students: count('student'),
      assessments: count('assessment'),
      saved: textOf(savedAt),
      hasSettings: true,
    };
  }
  const { parseBackup } = await rules();
  try {
    const file = fieldsOf(parseBackup(text));
    return {
      problem: null,
      name: textOf(fieldsOf(file['courseInfo'])['name']),
      students: listOf(file['students']).length,
      assessments: listOf(file['assessments']).length,
      saved: textOf(file['savedAt']),
      hasSettings: Boolean(file['courseInfo']),
    };
  } catch (failure) {
    return { ...NONE, problem: failure instanceof Error ? failure.message : String(failure) };
  }
}

/** What a backup never holds, as the window says it. */
export async function readNotInBackup(): Promise<readonly string[]> {
  const words = await rules();
  const takesWork = layer()
    .classes.read()
    .some(({ studentPage, sendWork }) => studentPage && sendWork);
  const always = [words.BULLETINS_NOT_IN_BACKUP, words.QUIZZES_NOT_IN_BACKUP, REFLECT_NOT_IN_BACKUP];
  return [...always, ...(takesWork ? [words.PHOTOS_NOT_IN_BACKUP] : [])];
}

type Known = ReturnType<typeof peopleIn>[number];

const peopleIn = (classId: ClassId) => layer().things.list(classId, 'person');

/** Everyone in the teacher's own classes, by their id and by their student number. */
async function everyoneKnown(): Promise<ReadonlyMap<string, Known>> {
  const all = layer()
    .classes.read()
    .flatMap(({ id, role }) => (role === 'owner' ? id : []));
  await Promise.all(all.map(id => bring(id).catch(() => undefined))); // one that won't come has nobody to match
  const known = new Map<string, Known>();
  for (const person of all.flatMap(peopleIn)) {
    known.set(person.id, person);
    if (person.schoolNumber) known.set(`#${person.schoolNumber}`, person);
  }
  return known;
}

/** Who they are, for those of its students the teacher has already. The server sends it with the class, and until then it
    is only shown: sent, it would be written over a newer name. */
const alreadyKnown = (edits: readonly Edit[], known: ReadonlyMap<string, Known>): readonly Edit[] =>
  edits.flatMap(edit => {
    if (!('thing' in edit) || edit.thing !== 'student' || edit.part !== 'person') return [];
    const { id, ...who } = known.get(textOf(edit.put)) ?? { id: null };
    return id === null ? [] : editsOf('person', id, { here: true, ...who });
  });

interface Plan {
  readonly id: ClassId;
  readonly edits: readonly Edit[];
}

/** The new class, and the changes that make it. */
async function planOf(text: string, name: string, known: ReadonlyMap<string, Known>): Promise<Plan> {
  const own = ownFile(text);
  if (own) {
    const id = toClassId(newId());
    const isKnown = (person: string): boolean => known.has(person);
    return { id, edits: editsFromFile(withUsualIds(own, newId, isKnown), { classId: id, name, newId, isKnown }) };
  }
  const { parseBackup, planRestore } = await rules();
  const file: unknown = parseBackup(text);
  const { cid, course, payload, ids } = fieldsOf(planRestore(parseBackup(text), { name }));
  const about = {
    classId: toClassId(cid),
    newId,
    personOf: ({ match_id: was, student_number: number }: Row) =>
      (known.get(`#${textOf(number)}`) ?? known.get(textOf(was)))?.id ?? null,
    dayOf: (moment: string) => dayIn(textOf(fieldsOf(course)['timezone']), new Date(moment)),
    now: new Date().toISOString(),
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- its rows are plain data, a table at a time
  const rows = withLeftOut(file as Row, { rows: payload as Rows, ids: ids as Readonly<Record<string, string>>, newId });
  return { id: about.classId, edits: editsFromRows(rows, about, plainText) };
}

/** Null when the file reads as a backup but no class can be made of it. */
export async function restoreClass(text: string, name: string): Promise<Restored | null> {
  try {
    const known = await everyoneKnown();
    const { id, edits } = await planOf(text, name, known);
    const { changes, things } = layer();
    const isUnsaved = `restore|${id}`;
    keepUnsaved(isUnsaved, true);
    await changes.open(id);
    changes.add(id, edits, { also: alreadyKnown(edits, known) });
    // With no internet it waits, and the class is here meanwhile. Refused, it is gone from here as well.
    const sent = sendNow(id)
      .catch(() => undefined)
      .then(() => things.read(id, 'class', id) !== null)
      .finally(() => keepUnsaved(isUnsaved, false));
    return { classId: id, sent };
  } catch (failure) {
    reportError(failure);
    return null;
  }
}
