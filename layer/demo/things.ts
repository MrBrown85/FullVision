// A class's settings, categories and competencies as Demo Mode's server holds them: every edit kept, and the newest not
// undone stands (database/functions/thing-land.sql). A thing is settled as a mark is, each field a part.
import type { Held, Json, ThingEdit, ThingRow } from '../change.ts';
import { isSame } from '../change.ts';
import { FIELDS } from '../fields.ts';
import { KEYS } from '../note-fields.ts';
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
export const SAMPLE: Landed = { id: '', madeAt: -Infinity, undoes: undefined, number: 0, isWithdrawn: false };

/** What a device can delete for good. */
const LEAVES = new Set(['student', 'assessment', 'rubric']);

/** Refuses what no device may change. */
export function checkThing({ thing, id, part }: ThingEdit, classId: ClassId): void {
  const isField =
    part === 'here' || (part === 'forever' && LEAVES.has(thing)) || (thing in FIELDS && part in FIELDS[thing]);
  if (!isField || READ_ONLY[thing]?.includes(part) || (thing === 'class' && id !== classId)) throw new Refused();
}

/** Whatever is made has one of these. */
const NAMED = new Set(
  `name title firstName person rubric criterion work handin student observation form bulletin words key day`.split(' '),
);
/** Those made for a student, and none for one deleted for good. */
const FOR_ONE = new Set([
  'report',
  'printed',
  'observation',
  'progress',
  'selfassessment',
  'reminder',
  'sticker',
  'try',
]);
/** Those whose time is kept. */
const DATED = new Set(['assessment', 'handin', 'observation', 'followup', 'form', 'reminder']);

export class DemoThings {
  /** How many times something has been deleted for good. */
  forgotten = 0;
  readonly #rows = new Map<string, Row>();
  readonly #ids = new Set<string>();
  /** The day the sample gave each piece of work: its marks are from then, whatever became of the date. */
  readonly #sampleDays = new Map<string, string>();

  constructor(sample: readonly ThingRow[]) {
    for (const { thing, id, goneAt, madeAt, fields } of sample) {
      if (typeof fields['assigned'] === 'string') this.#sampleDays.set(id, fields['assigned']);
      const { kept } = this.#add(thing, id, madeAt === undefined ? null : Date.parse(madeAt));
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

  /** Drops those of these kinds whose own student, work, hand-in, observation, rubric or row has gone. */
  #dropAll(kinds: readonly ThingRow['thing'][], owner: string): void {
    for (const { thing, id, kept } of this.#rows.values()) {
      const of = kept.put(owner);
      const isLeft = typeof of === 'string' && !this.#rows.has(`${owner === 'work' ? 'assessment' : owner}/${of}`);
      if (isLeft && kinds.includes(thing)) this.#drop(thing, id);
    }
  }

  /** Delete Forever, on work or a rubric in Recently Deleted. Null, or why it was passed over. */
  #forgetDeleted(thing: 'assessment' | 'rubric', id: string): string | null {
    const row = this.#rows.get(`${thing}/${id}`);
    if (!row) return 'gone';
    if (row.kept.put('here') === true) return 'not deleted';
    if (thing === 'rubric' && this.#isNeeded(id)) return 'needed';
    this.#drop(thing, id);
    if (thing === 'assessment') {
      this.#dropAll(
        ['passage', 'question', 'handin', 'file', 'team', 'try', 'printed', 'observation', 'feedback'],
        'work',
      );
      this.#dropAll(['file', 'markup'], 'handin');
      this.#dropAll(['followup'], 'observation');
    }
    this.#dropAll(['criterion'], 'rubric');
    this.#dropAll(['checkbox'], 'criterion');
    this.forgotten += 1;
    return null;
  }

  /** Deleted work is on it, or a copy's marks are kept under its rows. */
  #isNeeded(id: string): boolean {
    const isOwn = (row: unknown): boolean =>
      typeof row === 'string' && this.#rows.get(`criterion/${row}`)?.kept.put('rubric') === id;
    return [...this.#rows.values()].some(({ thing, kept }) =>
      thing === 'assessment'
        ? kept.put('rubric') === id && kept.put('here') !== true
        : thing === 'criterion' && kept.put('rubric') !== id && isOwn(kept.put('copyOf')),
    );
  }

  /** Deletes a withdrawn student for good, and the person with their last place. Null, or why it was passed over. */
  #forget(id: string): string | null {
    const row = this.#rows.get(`student/${id}`);
    if (!row) return 'gone';
    if (row.kept.put('here') === true) return 'not withdrawn';
    const person = row.kept.put('person');
    this.#drop('student', id);
    this.#dropAll(['handin', 'try', 'report', 'printed', 'observation'], 'student');
    this.#dropAll(['progress', 'selfassessment', 'reply', 'feedback', 'reminder', 'sticker'], 'student');
    this.#dropAll(['file', 'markup'], 'handin');
    this.#dropAll(['followup'], 'observation');
    this.forgotten += 1;
    const isElsewhere = [...this.#rows.values()].some(
      ({ thing, kept }) => thing === 'student' && kept.put('person') === person,
    );
    if (!isElsewhere && typeof person === 'string') this.#drop('person', person);
    return null;
  }

  /** Lands the edits of one change. Answers those passed over, and why. `now`: when the server had it. */
  land(edits: readonly ThingEdit[], by: Landed, now: number): readonly Json[] {
    const here = new Set(edits.filter(({ part, put }) => part === 'here' && put === true).map(keyOf));
    const isMade = new Set(
      [...here]
        // With nothing in it, it is being put back, and was deleted for good.
        .filter(key => edits.some(edit => keyOf(edit) === key && NAMED.has(edit.part)))
        // Nor is anything made for a student who was: the rest of the class's still is.
        .filter(key => !edits.some(edit => keyOf(edit) === key && this.#isForNobody(edit, here))),
    );
    const last = new Map(edits.map(edit => [`${keyOf(edit)}/${edit.part}`, edit]));
    return [...last.values()].flatMap(({ thing, id, part, put }): readonly Json[] => {
      if (part === 'forever') {
        const kept = thing === 'assessment' || thing === 'rubric' ? this.#forgetDeleted(thing, id) : this.#forget(id);
        return kept ? [{ thing, id, part, why: kept }] : [];
      }
      const key = keyOf({ thing, id });
      const had = this.#rows.get(key);
      if (had && thing === 'feedback' && had.kept.put(part) !== null) return [{ thing, id, part, why: 'answered' }];
      const row = had ?? (isMade.has(key) ? this.#add(thing, id, by.madeAt) : null);
      if (row && !had && thing === 'bulletin') row.kept.land({ part: 'postedAt', put: finely(now) }, SAMPLE);
      // Undone, what was made is gone, and still holds what it was made with.
      // What there is one of is made by whatever is first written on it, so that field is empty again.
      const isOwn = KEYS[thing]?.includes(part) ?? true;
      if (row && isMade.has(key) && part !== 'here') row.kept.confirm({ part, put: isOwn ? put : null }, SAMPLE);
      const why = row ? row.kept.land({ part, put }, by) : 'gone';
      return why ? [{ thing, id, part, why }] : [];
    });
  }

  /** `here`: what the same change makes. */
  #isForNobody = ({ thing, part, put }: ThingEdit, here: ReadonlySet<string>): boolean =>
    typeof put === 'string' &&
    ((FOR_ONE.has(thing) && part === 'student') || (thing === 'followup' && part === 'observation')) &&
    !here.has(`${part}/${put}`) &&
    !this.#rows.has(`${part}/${put}`);

  resettle(change: string, by: Landed): void {
    for (const { kept } of this.#rows.values()) kept.resettle(change, by);
  }

  /** Those of a kind, deleted ones too. */
  rows = (
    thing: ThingEdit['thing'],
  ): readonly { readonly id: string; readonly put: DemoMark['put']; readonly madeAt: number | null }[] =>
    [...this.#rows.values()]
      .filter(row => row.thing === thing)
      .map(({ id, kept, madeAt }) => ({ id, put: kept.put, madeAt }));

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
    return moment === SAMPLE.madeAt ? (this.#sampleDays.get(work) ?? null) : this.dayAt(classId, moment);
  }

  /** The day of this moment where the class is. */
  dayAt(classId: ClassId, moment: number): string {
    const kept = this.#rows.get(`class/${classId}`)?.kept.put('timeZone');
    // British Columbia keeps UTC-7 all year: database/tables/026-zone.sql.
    const timeZone = typeof kept === 'string' && kept !== 'America/Vancouver' ? kept : 'Etc/GMT+7';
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
      const fields = thing === 'markup' ? { ...held, ...givenIn(kept) } : held;
      const made = DATED.has(thing) && madeAt !== null && { madeAt: finely(madeAt) };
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
function givenIn(kept: DemoMark) {
  const given = kept.put('given');
  return { isGiven: isGiven(kept), wasGiven: given !== null, givenBefore: isGiven(kept) ? null : given };
}

/** The moment as the database writes it, to the millionth of a second. */
export const finely = (moment: number): string =>
  `${new Date(moment).toISOString().slice(0, -1)}${String(Math.floor((moment % 1) * 1000)).padStart(3, '0')}Z`;

const keyOf = ({ thing, id }: Pick<ThingEdit, 'thing' | 'id'>): string => `${thing}/${id}`;
