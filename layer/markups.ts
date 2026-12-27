// The teacher's marks on a student's work: ink, ticks, crosses and notes on a page, and comments pinned to a piece of
// writing or a moment of a recording. Each is kept by itself, so two devices on one page both keep what they made. The
// student has them once they are returned.
import type { Edit, Json } from './change.ts';
import type { Changes } from './changes.ts';
import type { AssessmentId, ClassId, FileId, HandinId, MarkupId, StudentId } from './ids.ts';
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

export interface Markups {
  read(classId: ClassId, place: Place): readonly Markup[];
  /** Leaves the place with these, and sends only what differs. Null: nothing does. */
  save(classId: ClassId, place: Place, marks: readonly Markup[]): string | null;
  /** Whether any mark on this student's work, or any rubbed out, waits for a Return. */
  isWaiting(classId: ClassId, work: AssessmentId, student: StudentId): boolean;
  /** Whether the student has any mark on their work. */
  hasAny(classId: ClassId, work: AssessmentId, student: StudentId): boolean;
  /** What a Return does to those on this student's work, for the screen until the server answers. */
  asGiven(classId: ClassId, work: AssessmentId, student: StudentId): readonly Edit[];
}

export function openMarkups({ changes, things }: { readonly changes: Changes; readonly things: Things }): Markups {
  const at = (classId: ClassId, { handin, file }: Place) =>
    things.list(classId, 'markup').filter(each => each.handin === handin && each.file === (file ?? null));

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

  return {
    read: (classId, place) => at(classId, place).map(({ id, put }) => ({ id, put: put ?? {} })),
    save(classId, place, marks) {
      const { handin, file = null } = place;
      const edits = editsTo(
        changes,
        classId,
        marks.map(({ id, put }) => ({ thing: 'markup' as const, id, fields: { handin, file, put } })),
        at(classId, place).map(({ id }) => ({ thing: 'markup' as const, id })),
      );
      const touched = new Set(edits.map(({ id }) => id));
      // The student hasn't what was only just made or rubbed out.
      const also = [...touched].flatMap(id => editsOf('markup', id, { isGiven: false }));
      return edits.length ? changes.add(classId, edits, also) : null;
    },
    isWaiting: (classId, work, student) => allOn(classId, work, student).some(({ isGiven }) => !isGiven),
    hasAny: (classId, work, student) => allOn(classId, work, student).some(({ wasGiven }) => wasGiven),
    asGiven: (classId, work, student) =>
      allOn(classId, work, student)
        .filter(({ isGiven }) => !isGiven)
        .flatMap(({ id }) => editsOf('markup', id, { isGiven: true, wasGiven: true })),
  };
}
