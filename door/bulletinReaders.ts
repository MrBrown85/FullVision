// Who can open a class's bulletins and who has. The bulletins come with the class; this is asked of the server, and what it
// last said stands until it answers again.
import { fieldsOf, textOf } from '../data-api/check.ts';
import { isSame } from '../data-api/same.ts';
import { noteChoice } from './changes.ts';
import type { BulletinId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import { isDemo } from './open.ts';
import { layer } from './parts.ts';
import { cards } from './session.ts';

type Seen = Awaited<ReturnType<ReturnType<typeof layer>['bulletins']['readers']>>;

interface Said {
  /** The last day each student's card works. */
  readonly cardWorksUntil: ReadonlyMap<StudentId, string>;
  readonly seen: Seen;
  /** The bulletins it was asked about. */
  readonly asked: readonly BulletinId[];
}
const said = new Map<ClassId, Said>();

const postedIn = (classId: ClassId): readonly BulletinId[] =>
  layer()
    .bulletins.list(classId)
    .filter(({ isPosted }) => isPosted)
    .map(({ id }) => id);

async function ask(classId: ClassId): Promise<Said> {
  const posted = postedIn(classId);
  const [rows, seen] = await Promise.all([cards.read(classId), layer().bulletins.readers(classId, posted)]);
  if (!Array.isArray(rows)) throw new Error('The cards did not come.');
  // Demo Mode's students read theirs without a card.
  const all = isDemo()
    ? layer()
        .students.list(classId)
        .map(({ id }) => [id, '9999-12-31'] as const)
    : rows.map(fieldsOf).map(row => [toStudentId(row['student']), textOf(row['worksUntil'])] as const);
  return { cardWorksUntil: new Map(all), seen, asked: posted };
}

/** Whether one has come that it was never asked about, as when the class opens after the first ask. */
export const isNewToReaders = (classId: ClassId): boolean => {
  const asked = said.get(classId)?.asked;
  return asked !== undefined && postedIn(classId).some(id => !asked.includes(id));
};

/** Tells the pages when what it hears is new. False when there was no answer, and the last stands. */
export async function askReaders(classId: ClassId): Promise<boolean> {
  const now = await ask(classId).catch(() => null);
  const had = said.get(classId);
  const plain = ({ cardWorksUntil, seen, asked }: Said) => [[...cardWorksUntil], seen, asked];
  if (!now) return false;
  if (had && isSame(plain(had), plain(now))) return true;
  said.set(classId, now);
  noteChoice();
  return true;
}

/** Each of these in the class list's order. A student whose page is paused, or who has no card that works, is not among
    those who can see: they are never said to have missed one. */
export interface Audience {
  readonly canSee: readonly StudentId[];
  readonly paused: readonly StudentId[];
  readonly withoutCard: readonly StudentId[];
  readonly seen: Seen;
  readonly asked: readonly BulletinId[];
}

/** Null until the server has answered once. */
export function readAudience(classId: ClassId): Audience | null {
  const last = said.get(classId);
  if (!last) return null;
  const today = layer().today(classId);
  const students = layer().students.list(classId);
  const works = ({ id }: { readonly id: StudentId }): boolean => (last.cardWorksUntil.get(id) ?? '') >= today;
  const open = students.filter(({ pagePaused }) => !pagePaused);
  return {
    canSee: open.filter(works).map(({ id }) => id),
    paused: students.filter(({ pagePaused }) => pagePaused).map(({ id }) => id),
    withoutCard: open.filter(student => !works(student)).map(({ id }) => id),
    seen: last.seen,
    asked: last.asked,
  };
}

/** Those who can see it and have, and what each answered with: null for nothing. */
export const seenBy = ({ canSee, seen }: Audience, id: BulletinId) =>
  canSee.flatMap(student => {
    const reader = seen[id]?.[student];
    return reader ? [{ student, reaction: reader.reaction }] : [];
  });
