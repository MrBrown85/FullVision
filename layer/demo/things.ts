// A class's settings, categories and competencies as Demo Mode's server holds them: every edit kept, and the newest not
// undone stands (database/functions/thing-land.sql). A thing is settled as a mark is, each field a part.
import type { Held, Json, ThingEdit, ThingRow } from '../change.ts';
import { FIELDS } from '../fields.ts';
import type { ClassId } from '../ids.ts';
import { Refused } from './kept.ts';
import { DemoMark } from './mark.ts';
import type { Landed } from './mark.ts';

interface Row {
  readonly thing: ThingEdit['thing'];
  readonly id: string;
  readonly kept: DemoMark;
}

/** What was there before any change. */
const SAMPLE: Landed = { id: '', madeAt: -Infinity, undoes: undefined, number: 0, isWithdrawn: false };

/** Refuses what no device may change. */
export function checkThing({ thing, id, part }: ThingEdit, classId: ClassId): void {
  const isField = part === 'here' || (thing in FIELDS && part in FIELDS[thing]);
  if (!isField || (thing === 'class' && id !== classId)) throw new Refused();
}

export class DemoThings {
  readonly #rows = new Map<string, Row>();
  readonly #ids = new Set<string>();

  constructor(sample: readonly ThingRow[]) {
    for (const { thing, id, goneAt, fields } of sample) {
      const { kept } = this.#add(thing, id);
      const held = Object.entries({ ...fields, here: goneAt === undefined });
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a sample row's own fields, by their names
      for (const [part, put] of held) kept.land({ part, put } as Held, SAMPLE);
    }
  }

  has = (id: string): boolean => this.#ids.has(id);

  /** Lands the edits of one change. Answers those passed over, and why. */
  land(edits: readonly ThingEdit[], by: Landed): readonly Json[] {
    const isMade = new Set(edits.filter(({ part, put }) => part === 'here' && put === true).map(keyOf));
    const last = new Map(edits.map(edit => [`${keyOf(edit)}/${edit.part}`, edit]));
    return [...last.values()].flatMap(({ thing, id, part, put }) => {
      const key = keyOf({ thing, id });
      const row = this.#rows.get(key) ?? (isMade.has(key) ? this.#add(thing, id) : null);
      const why = row ? row.kept.land({ part, put }, by) : 'gone';
      return why ? [{ thing, id, part, why }] : [];
    });
  }

  resettle(change: string, by: Landed): void {
    for (const { kept } of this.#rows.values()) kept.resettle(change, by);
  }

  /** Whether the class keeps grades back until they are returned. */
  isHeld(classId: ClassId): boolean {
    const row = this.#rows.get(`class/${classId}`);
    return row?.kept.put('studentPage') === true && row.kept.put('returns') === 'on_return';
  }

  /** Whoever took a grade back saw a class that holds them: an older setting sent later can't undo it. */
  confirmHeld(classId: ClassId, by: Landed): void {
    const row = this.#rows.get(`class/${classId}`);
    row?.kept.confirm({ part: 'studentPage', put: true }, by);
    row?.kept.confirm({ part: 'returns', put: 'on_return' }, by);
  }

  /** Those changed since a number, whole. Null: all of them. */
  since(number: number | null, now: string): readonly ThingRow[] {
    return [...this.#rows.values()].flatMap(({ thing, id, kept }) => {
      if (number !== null && !kept.partsSince(number).length) return [];
      const { here, ...fields } = Object.fromEntries(kept.partsSince(null).map(({ part, put }) => [part, put]));
      return [{ thing, id, fields, ...(here !== true && { goneAt: now }) }];
    });
  }

  #add(thing: Row['thing'], id: string): Row {
    const row = { thing, id, kept: new DemoMark() };
    this.#rows.set(`${thing}/${id}`, row);
    this.#ids.add(id);
    return row;
  }
}

const keyOf = ({ thing, id }: Pick<ThingEdit, 'thing' | 'id'>): string => `${thing}/${id}`;
