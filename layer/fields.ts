// Everything of a class a device may change that isn't a mark, thing by thing, and how each field is read. The database
// keeps the same list (database/tables/095-field.sql) and refuses anything else.
import type { Json } from './change.ts';
import type { CategoryId, ClassId, CompetencyId, CourseId, FolderId, PersonId, StudentId, UnitId } from './ids.ts';

type Put = Json | undefined;

/** One reporting term. Days are YYYY-MM-DD. */
interface Term {
  readonly number: number;
  readonly name: string;
  readonly starts: string;
  readonly ends: string;
}

const text = (put: Put): string => (typeof put === 'string' ? put : '');
const words = (put: Put): string | null => (typeof put === 'string' ? put : null);
const number = (put: Put): number => (typeof put === 'number' ? put : 0);
const amount = (put: Put): number | null => (typeof put === 'number' ? put : null);
const isOn = (put: Put): boolean => put === true;
const isOnUnlessOff = (put: Put): boolean => put !== false;
const choice = (put: Put): boolean | null => (typeof put === 'boolean' ? put : null);
const list = (put: Put): readonly string[] => (Array.isArray(put) ? put.map((each: Put) => text(each)) : []);
const isFields = (put: Put): put is { readonly [key: string]: Json } =>
  typeof put === 'object' && put !== null && !Array.isArray(put);
const whole = (put: Put): { readonly [key: string]: Json } | null => (isFields(put) ? put : null);
/** One of these, else the first. */
const oneOf =
  <const T extends string>(first: T, ...others: readonly T[]) =>
  (put: Put): T =>
    others.find(each => each === put) ?? first;
/** The id of a thing, kept as the id it is. */
const idOf =
  <T extends string>() =>
  (put: Put): T | null =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an id is made on a device and only ever handed back
    typeof put === 'string' ? (put as T) : null;

const terms = (put: Put): readonly Term[] | null =>
  Array.isArray(put)
    ? put.filter(isFields).map(term => ({
        number: number(term.number),
        name: text(term.name),
        starts: text(term.starts),
        ends: text(term.ends),
      }))
    : null;

export const FIELDS = {
  class: {
    name: text,
    grade: words,
    block: words,
    description: words,
    lateWork: words,
    colour: words,
    timeZone: (put: Put) => text(put) || 'America/Vancouver',
    isArchived: isOn,
    courses: list,
    terms,
    gradingStyle: oneOf('proficiency', 'letter', 'both'),
    method: oneOf('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'),
    decay: amount,
    recentLimit: amount,
    levelOrder: oneOf('desc', 'asc'),
    foldersAsOne: isOnUnlessOff,
    coursesEqual: isOn,
    scale: whole,
    typeWeights: whole,
    roundPercent: choice,
    studentPage: isOn,
    /** Null: never chosen, so a grade shows as soon as it is saved. */
    returns: (put: Put) => (put === 'on_return' || put === 'on_save' ? put : null),
    cardsWorkUntil: words,
    sendWork: isOn,
    keepPhotos: oneOf('end_of_year', 'end_of_term'),
    reflect: isOn,
    showOverall: isOn,
  },
  category: { name: text, weight: number, counting: oneOf('points', 'percent'), position: number },
  unit: { name: text, colour: words, position: number },
  course: { name: text, colour: words, position: number },
  folder: { name: text, colour: words, isOne: isOnUnlessOff, position: number },
  competency: {
    name: text,
    code: words,
    words,
    source: words,
    iCan: list,
    heading: words,
    bankId: words,
    colour: words,
    course: idOf<CourseId>(),
    folder: idOf<FolderId>(),
    position: number,
  },
  /** Who a student is. `students.ts` reads them with their place in a class. */
  person: { firstName: text, lastName: text, preferred: text, pronouns: text, schoolNumber: text, born: words },
  student: {
    person: idOf<PersonId>(),
    position: number,
    designations: list,
    isFlagged: isOn,
    /** Show Overall Grade on their page. Null: as the class has it. */
    showOverall: choice,
    pagePaused: isOn,
  },
} as const;

export interface ThingIds {
  readonly class: ClassId;
  readonly category: CategoryId;
  readonly unit: UnitId;
  readonly course: CourseId;
  readonly folder: FolderId;
  readonly competency: CompetencyId;
  readonly person: PersonId;
  readonly student: StudentId;
}
export type ThingName = keyof typeof FIELDS;
type Readers<T extends ThingName> = (typeof FIELDS)[T];
/** What is in a thing of this kind. */
export type Fields<T extends ThingName> = {
  readonly [F in keyof Readers<T>]: Readers<T>[F] extends (put: Put) => infer V ? V : never;
};
/** Any field of any thing. `here`: made, deleted or put back. `forever`: a withdrawn student, deleted for good. */
export type FieldName = { [T in ThingName]: keyof Readers<T> }[ThingName] | 'here' | 'forever' | 'goneAt';
