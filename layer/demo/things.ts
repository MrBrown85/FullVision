// A class's settings, categories and competencies as Demo Mode's server holds them: every edit kept, and the newest not
// undone stands (database/functions/thing-land.sql). A thing is settled as a mark is, each field a part.
import type { Held, Json, ThingEdit, ThingRow } from '../change.ts';
import { isSame } from '../change.ts';
import { FIELDS } from '../fields.ts';
import { READ_ONLY } from '../work-fields.ts';
import type { ClassId } from '../ids.ts';
import { Refused } from './kept.ts';
import { DemoMark } from './mark.ts';
import type { Landed } from './mark.ts';

interface Row {
  readonly thing: ThingEdit['thing'];
  readonly id: string;
  readonly kept: DemoMark;
  /** When the change that made it was made. Null: it was there before any. */
  readonly madeAt: number | null;
}

/** What was there before any change. */
const SAMPLE: Landed = { id: '', madeAt: -Infinity, undoes: undefined, number: 0, isWithdrawn: false };

/** Refuses what no device may change. */
export function checkThing({ thing, id, part }: ThingEdit, classId: ClassId): void {
  const isField =
    part === 'here' || (thing === 'student' && part === 'forever') || (thing in FIELDS && part in FIELDS[thing]);
  if (!isField || READ_ONLY[thing]?.includes(part) || (thing === 'class' && id !== classId)) throw new Refused();
}

const NAMED = new Set(['name', 'title', 'firstName', 'person', 'rubric', 'criterion', 'work', 'handin', 'student']);

export class DemoThings {
  /** How many students have been deleted for good. */
  forgotten = 0;
  readonly #rows = new Map<string, Row>();
  readonly #ids = new Set<string>();

  constructor(sample: readonly ThingRow[]) {
    for (const { thing, id, goneAt, fields } of sample) {
      const { kept } = this.#add(thing, id, null);
      const held = Object.entries({ ...fields, here: goneAt === undefined });
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a sample row's own fields, by their names
      for (const [part, put] of held) kept.land({ part, put } as Held, SAMPLE);
    }
  }

  has = (id: string): boolean => this.#ids.has(id);

  /** The pages of these, which are too big to come with the class: public.printed_pages. */
  pages(ids: readonly string[]): Readonly<Record<string, string>> {
    const own = ids.map(id => [id, this.#rows.get(`printed/${id}`)?.kept.put('pages')] as const);
    return Object.fromEntries(own.filter((each): each is [string, string] => typeof each[1] === 'string'));
  }

  /** Drops those of these kinds whose own student or hand-in has gone. */
  #dropAll(kinds: readonly ThingRow['thing'][], owner: 'student' | 'handin'): void {
    for (const { thing, id, kept } of this.#rows.values()) {
      const of = kept.put(owner);
      if (kinds.includes(thing) && typeof of === 'string' && !this.#rows.has(`${owner}/${of}`)) this.#drop(thing, id);
    }
  }

  /** Deletes a withdrawn student for good, and the person with their last place. Null, or why it was passed over. */
  #forget(id: string): string | null {
    const row = this.#rows.get(`student/${id}`);
    if (!row) return 'gone';
    if (row.kept.put('here') === true) return 'not withdrawn';
    const person = row.kept.put('person');
    this.#drop('student', id);
    this.#dropAll(['handin', 'try', 'report', 'printed'], 'student');
    this.#dropAll(['file', 'markup'], 'handin');
    this.forgotten += 1;
    const isElsewhere = [...this.#rows.values()].some(
      ({ thing, kept }) => thing === 'student' && kept.put('person') === person,
    );
    if (!isElsewhere && typeof person === 'string') this.#drop('person', person);
    return null;
  }

  /** Lands the edits of one change. Answers those passed over, and why. */
  land(edits: readonly ThingEdit[], by: Landed): readonly Json[] {
    const isMade = new Set(
      edits
        .filter(({ part, put }) => part === 'here' && put === true)
        .map(keyOf)
        // Without a name, or what it is in, it is being put back, and was deleted for good.
        .filter(key => edits.some(edit => keyOf(edit) === key && NAMED.has(edit.part)))
        // Nor is a report made for a student who was: the rest of the class's still is.
        .filter(key => !edits.some(edit => keyOf(edit) === key && this.#isForNobody(edit))),
    );
    const last = new Map(edits.map(edit => [`${keyOf(edit)}/${edit.part}`, edit]));
    return [...last.values()].flatMap(({ thing, id, part, put }): readonly Json[] => {
      if (part === 'forever') {
        const kept = this.#forget(id);
        return kept ? [{ thing, id, part, why: kept }] : [];
      }
      const key = keyOf({ thing, id });
      const row = this.#rows.get(key) ?? (isMade.has(key) ? this.#add(thing, id, by.madeAt) : null);
      // Undone, what was made is gone, and still holds what it was made with.
      // A report is made by whatever is first written on it, so that field is empty again.
      const isOwn = thing !== 'report' || part === 'student' || part === 'report';
      if (row && isMade.has(key) && part !== 'here') row.kept.confirm({ part, put: isOwn ? put : null }, SAMPLE);
      const why = row ? row.kept.land({ part, put }, by) : 'gone';
      return why ? [{ thing, id, part, why }] : [];
    });
  }

  #isForNobody = ({ thing, part, put }: ThingEdit): boolean =>
    (thing === 'report' || thing === 'printed') &&
    part === 'student' &&
    !(typeof put === 'string' && this.#rows.has(`student/${put}`));

  resettle(change: string, by: Landed): void {
    for (const { kept } of this.#rows.values()) kept.resettle(change, by);
  }

  /** Those of a kind, deleted ones too. */
  rows = (thing: ThingEdit['thing']): readonly { readonly id: string; readonly put: DemoMark['put'] }[] =>
    [...this.#rows.values()].filter(row => row.thing === thing).map(({ id, kept }) => ({ id, put: kept.put }));

  /** The same, as they would be once settled again. */
  standing = (thing: ThingEdit['thing']): readonly { readonly id: string; readonly put: DemoMark['put'] }[] =>
    [...this.#rows.values()].filter(row => row.thing === thing).map(({ id, kept }) => ({ id, put: kept.standing }));

  /** What a student sends, or the server itself writes: no device's change. */
  take({ thing, id, fields }: ThingRow, by: Landed): void {
    const { kept } = this.#rows.get(`${thing}/${id}`) ?? this.#add(thing, id, by.madeAt);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a row's own fields, by their names
    for (const [part, put] of Object.entries({ here: true, ...fields })) kept.land({ part, put } as Held, by);
  }

  /** Gives students the marks on these hand-ins as they are now: fv.markup_give. Null: on every one. */
  giveMarkups(handins: readonly string[] | null, by: Landed): void {
    // The copy is the server's own: it goes by the order things landed in, and an Undo of what gave it doesn't take it.
    const own: Landed = { ...by, id: '', madeAt: by.number ?? 0 };
    for (const { thing, kept } of this.#rows.values()) {
      const isTheirs = thing === 'markup' && (!handins || handins.some(id => id === kept.put('handin')));
      const isLater = handins && (kept.putAt('put') > by.madeAt || kept.putAt('here') > by.madeAt);
      if (!isTheirs || isLater || isGiven(kept)) continue;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the student's copy, a part no device can name
      kept.land({ part: 'given', put: shownIn(kept) } as unknown as Held, own);
    }
  }

  /** Whether a student was given any mark on these hand-ins. */
  hasMarks = (handins: readonly string[]): boolean =>
    [...this.#rows.values()].some(
      ({ thing, kept }) =>
        thing === 'markup' && handins.some(id => id === kept.put('handin')) && kept.put('given') !== null,
    );

  /** Whether the class keeps grades back until they are returned. */
  isHeld(classId: ClassId): boolean {
    const row = this.#rows.get(`class/${classId}`);
    return row?.kept.put('studentPage') === true && row.kept.put('returns') === 'on_return';
  }

  /** A reading benchmark is a record, and never returned. */
  isReading = (work: string): boolean => this.#rows.get(`assessment/${work}`)?.kept.put('scoring') === 'reading';

  /** On work with no date, the day of this moment where the class is. Null: the work has a date. */
  dayOn(work: string, classId: ClassId, moment: number): string | null {
    if (this.#rows.get(`assessment/${work}`)?.kept.put('assigned')) return null;
    const kept = this.#rows.get(`class/${classId}`)?.kept.put('timeZone');
    const timeZone = typeof kept === 'string' ? kept : 'America/Vancouver';
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(moment);
  }

  /** Whoever took a grade back saw a class that holds them: an older setting sent later can't undo it. */
  confirmHeld(classId: ClassId, by: Landed): void {
    const row = this.#rows.get(`class/${classId}`);
    row?.kept.confirm({ part: 'studentPage', put: true }, by);
    row?.kept.confirm({ part: 'returns', put: 'on_return' }, by);
  }

  /** Those changed since a number, whole. Null: all of them. */
  since(number: number | null): readonly ThingRow[] {
    return [...this.#rows.values()].flatMap(({ thing, id, kept, madeAt }) => {
      if (number !== null && !kept.partsSince(number).length) return [];
      const {
        here,
        given: _given,
        pages: _pages,
        ...held
      } = Object.fromEntries(kept.partsSince(null).map(({ part, put }): [string, Json] => [part, put]));
      const fields =
        thing === 'markup' ? { ...held, isGiven: isGiven(kept), wasGiven: kept.put('given') !== null } : held;
      const made = (thing === 'assessment' || thing === 'handin') && madeAt !== null && { madeAt: finely(madeAt) };
      return [
        { thing, id, fields, ...made, ...(here !== true && { goneAt: finely(Math.max(0, kept.putAt('here'))) }) },
      ];
    });
  }

  #drop(thing: Row['thing'], id: string): void {
    this.#rows.delete(`${thing}/${id}`);
    this.#ids.delete(id);
  }

  #add(thing: Row['thing'], id: string, madeAt: number | null): Row {
    const row = { thing, id, kept: new DemoMark(), madeAt };
    this.#rows.set(`${thing}/${id}`, row);
    this.#ids.add(id);
    return row;
  }
}

/** What a student would be given of a mark on their work now. */
const shownIn = (kept: DemoMark): Json => (kept.put('here') === true ? kept.put('put') : null);

const isGiven = (kept: DemoMark): boolean => isSame(shownIn(kept), kept.put('given'));

/** The moment as the database writes it, to the millionth of a second. */
const finely = (moment: number): string =>
  `${new Date(moment).toISOString().slice(0, -1)}${String(Math.floor((moment % 1) * 1000)).padStart(3, '0')}Z`;

const keyOf = ({ thing, id }: Pick<ThingEdit, 'thing' | 'id'>): string => `${thing}/${id}`;
