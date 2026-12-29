// The teacher's marks on a student's work: ink, ticks, crosses and notes on a page, and comments pinned to a piece of
// writing or a moment of a recording. Each is kept by itself, so two devices on one page both keep what they made. The
// student has them once they are returned.
import type { Edit, Json } from './change.ts';
import type { Changes } from './changes.ts';
import type { AssessmentId, ClassId, FileId, HandinId, MarkupId, StudentId } from './ids.ts';
import { number } from './reads.ts';
import { editsOf } from './things.ts';
import type { Thing, Things } from './things.ts';
import { editsTo } from './whole.ts';

/** A page, or with no file the writing or recording it was handed in with. */
interface Place {
  readonly handin: HandinId;
  readonly file?: FileId;
}

interface Markup {
  readonly id: MarkupId;
  /** As it is drawn: database/tables/086-is-markup.sql says what each kind holds. */
  readonly put: Readonly<Record<string, Json>>;
}

interface Given extends Place, Markup {}

export interface Markups {
  /** In the order they were made. */
  read(classId: ClassId, place: Place): readonly Markup[];
  /** Leaves the place with these, and sends only what differs. Null: nothing does. `seen`: what the page had, so any made
      on another device since stays. */
  save(classId: ClassId, place: Place, marks: readonly Markup[], seen?: readonly MarkupId[]): string | null;
  /** Whether any that holds this was ever made there, those rubbed out too: a recording's comments hold `at`, a writing's
      don't, and both are on the work as a whole. */
  isBegun(classId: ClassId, place: Place, holds: string): boolean;
  /** Whether any mark on this student's work, or any rubbed out, waits for a Return. */
  isWaiting(classId: ClassId, work: AssessmentId, student: StudentId): boolean;
  /** Whether the student has any mark on their work. */
  hasAny(classId: ClassId, work: AssessmentId, student: StudentId): boolean;
  /** What the student has on their work: each as it was given, and where. */
  given(classId: ClassId, work: AssessmentId, student: StudentId): readonly Given[];
  /** What a Return does to those on this student's work, for the screen until the server answers. */
  asGiven(classId: ClassId, work: AssessmentId, student: StudentId): readonly Edit[];
}

const placeOf = ({ put }: Pick<Thing<'markup'>, 'put'>): number => number(put?.place);

type Held = Thing<'markup'>['put'];
/** What the student has of it. Null: nothing. */
const copyIn = ({ isGiven, wasGiven, givenBefore, put }: Thing<'markup'>): Held =>
  wasGiven && isGiven ? put : givenBefore;

/** Those there are, by where they are and by whose work it is. */
function markupsIn(things: Things) {
  const isAt =
    ({ handin, file }: Place) =>
    (each: Thing<'markup'>): boolean =>
      each.handin === handin && each.file === (file ?? null);
  const at = (classId: ClassId, place: Place) =>
    things
      .list(classId, 'markup')
      .filter(isAt(place))
      .sort((one, other) => placeOf(one) - placeOf(other));
  const goneFrom = (classId: ClassId, place: Place) => things.deleted(classId, 'markup').filter(isAt(place));

  /** Every mark on this student's work, those rubbed out too. */
  function allOn(classId: ClassId, work: AssessmentId, student: StudentId): readonly Thing<'markup'>[] {
    const handins = things
      .list(classId, 'handin')
      .filter(each => each.work === work && each.student === student)
      .map(({ id }) => id);
    return [...things.list(classId, 'markup'), ...things.deleted(classId, 'markup')].filter(
      ({ handin }) => handin && handins.includes(handin),
    );
  }
  return { at, goneFrom, allOn };
}

export function openMarkups({ changes, things }: { readonly changes: Changes; readonly things: Things }): Markups {
  const { at, goneFrom, allOn } = markupsIn(things);
  return {
    read: (classId, place) =>
      at(classId, place).map(({ id, put }) => {
        const { place: _place, ...drawn } = put ?? {};
        return { id, put: drawn };
      }),
    isBegun: (classId, place, holds) =>
      [...at(classId, place), ...goneFrom(classId, place)].some(({ put }) => put && holds in put),
    save(classId, place, marks, seen) {
      const { handin, file = null } = place;
      const now = at(classId, place);
      // One put back takes the place it had.
      const places = new Map([...now, ...goneFrom(classId, place)].map(each => [each.id, placeOf(each)]));
      let last = Math.max(0, ...places.values());
      const edits = editsTo(
        changes,
        classId,
        marks.map(({ id, put }) => {
          const fields = { handin, file, put: { ...put, place: places.get(id) ?? (last += 1) } };
          return { thing: 'markup' as const, id, fields };
        }),
        now.filter(({ id }) => !seen || seen.includes(id)).map(({ id }) => ({ thing: 'markup' as const, id })),
      );
      const touched = new Set(edits.map(({ id }) => id));
      // The student hasn't what was only just made or rubbed out: they have what they were given.
      const had = new Map<string, Held>(now.map(each => [each.id, copyIn(each)]));
      const also = [...touched].flatMap(id =>
        editsOf('markup', id, { isGiven: false, ...(had.get(id) && { givenBefore: had.get(id) }) }),
      );
      return edits.length ? changes.add(classId, edits, { also }) : null;
    },
    isWaiting: (classId, work, student) => allOn(classId, work, student).some(({ isGiven }) => !isGiven),
    hasAny: (classId, work, student) => allOn(classId, work, student).some(({ wasGiven }) => wasGiven),
    given: (classId, work, student) =>
      allOn(classId, work, student).flatMap(each => {
        const put = copyIn(each);
        return put && each.handin
          ? [{ id: each.id, handin: each.handin, ...(each.file && { file: each.file }), put }]
          : [];
      }),
    asGiven: (classId, work, student) =>
      allOn(classId, work, student)
        .filter(({ isGiven }) => !isGiven)
        .flatMap(({ id }) => editsOf('markup', id, { isGiven: true, wasGiven: true, givenBefore: null })),
  };
}
