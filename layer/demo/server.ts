// Demo Mode's server: answers `exchange` in the page by the rules of the new database (database/functions/exchange.sql).
// The database's own tests hold it to them. It keeps nothing: a page opened again starts from the sample class.
import { markKey } from '../change.ts';
import type { Answer, ClassRow, Edit, Held, Json, MarkEdit, PartOf, Server, ThingEdit, ThingRow } from '../change.ts';
import type { AssessmentId, ClassId, StudentId } from '../ids.ts';
import { keptFrom, Refused } from './kept.ts';
import { DemoMark } from './mark.ts';
import type { Landed } from './mark.ts';
import { checkThing, DemoThings } from './things.ts';

/** The sample class, and what the stand-in needs to know of a class that it doesn't keep itself yet. */
interface DemoClass {
  /** The class and everything in it that `fields.ts` has, as the page opens. */
  readonly things: readonly ThingRow[];
  /** Every assessment, criterion and checkbox in it, those in Recently Deleted too. */
  readonly ids: ReadonlySet<string>;
  /** The benchmark assessments, which are never returned. */
  readonly readings: ReadonlySet<string>;
}

interface Needs {
  readonly classIds: () => readonly ClassId[];
  readonly classOf: (classId: ClassId) => DemoClass | undefined;
  /** In milliseconds, and finer than one: two saves can come in the same millisecond here, with no internet between. */
  readonly now: () => number;
}

type Sent = Parameters<Server['exchange']>[0]['changes'][number];
type Outcome = Answer['outcomes'][number];

/** The longest a change can have waited on a device: 180 days. */
const OLDEST = 180 * 24 * 3_600_000;
/** The least time between two changes of one device, in milliseconds. */
const STEP = 0.001;

interface Asked {
  readonly things: readonly ThingEdit[];
  /** `held`: what a mark's edit would keep. Null: what it is about is gone. */
  readonly marks: readonly { readonly edit: MarkEdit; readonly held: Held | null }[];
}
interface Placed {
  readonly student: StudentId;
  readonly work: AssessmentId;
  readonly mark: DemoMark;
}

/** One class as the server holds it. */
class HeldClass {
  number = 0;
  /** The last time marks were removed for good. A device older than that takes the whole class again. */
  wholeAfter = 0;
  readonly #classId: ClassId;
  readonly #needs: Needs;
  readonly #things: DemoThings;
  #clock = 0;
  readonly #marks = new Map<string, Placed>();
  readonly #changes = new Map<string, { readonly landed: Landed; readonly outcome: Outcome }>();
  readonly #lastMadeAt = new Map<string, number>();

  constructor(classId: ClassId, needs: Needs) {
    this.#classId = classId;
    this.#needs = needs;
    this.#things = new DemoThings(needs.classOf(classId)?.things ?? []);
  }

  land({ id, age, undoes, edits }: Sent, device: string): Outcome {
    const known = this.#changes.get(id);
    if (known) return known.outcome;
    // Forward with every change, as the database's finer clock is.
    const now = Math.max(this.#clock + STEP, this.#needs.now());
    this.#clock = now;
    const waited = Math.min(Math.max(age, 0), OLDEST);
    const madeAt = Math.max((this.#lastMadeAt.get(device) ?? -Infinity) + STEP, now - waited);
    this.#lastMadeAt.set(device, madeAt);

    const asked = this.#read(edits);
    if (asked) this.number += 1;
    const landed: Landed = { id, madeAt, undoes, number: asked ? this.number : null, isWithdrawn: false };
    const outcome: Outcome = asked
      ? { id, is: 'done', passedOver: this.#apply(asked, landed, new Date(now).toISOString()) }
      : { id, is: 'refused', why: 'not possible' };
    this.#changes.set(id, { landed, outcome });
    return outcome;
  }

  /** Takes away the marks of what is gone for good, and every device takes the class again. */
  #forget(): void {
    for (const [key, { student, work, mark }] of this.#marks) {
      const isHere = this.#has(student) && this.#has(work);
      mark.forget(held => isHere && namedIn(held).every(this.#has));
      if (!isHere) this.#marks.delete(key);
    }
    this.number += 1;
    this.wholeAfter = this.number;
  }

  /** The class itself, for the list of classes. */
  row(): ThingRow | undefined {
    return this.since(null).things.find(({ thing }) => thing === 'class');
  }

  since(number: number | null): Pick<Answer, 'marks' | 'returns' | 'things'> {
    const all = [...this.#marks.values()];
    return {
      things: this.#things.since(number, new Date(this.#needs.now()).toISOString()),
      marks: all.flatMap(({ student, work, mark }) => {
        const parts = mark.partsSince(number);
        return parts.length ? [{ student, work, parts }] : [];
      }),
      returns: all.flatMap(({ student, work, mark }) => {
        const returned = mark.returnedSince(number);
        return returned ? [{ ...returned, student, work }] : [];
      }),
    };
  }

  #has = (id: string): boolean => this.#things.has(id) || Boolean(this.#needs.classOf(this.#classId)?.ids.has(id));

  /** What each edit would do. Null: the change is refused. */
  #read(edits: readonly Edit[]): Asked | null {
    const [things, marks]: [ThingEdit[], Asked['marks'][number][]] = [[], []];
    try {
      for (const edit of edits) {
        if ('thing' in edit) {
          checkThing(edit, this.#classId);
          things.push(edit);
        } else {
          const isHere = [edit.student, edit.work, ...namedIn(edit)].every(this.#has);
          marks.push({ edit, held: isHere ? keptFrom(edit) : null });
        }
      }
    } catch (error) {
      if (error instanceof Refused) return null;
      throw error;
    }
    return { things, marks };
  }

  /** Does what a change asks. Answers the edits that were passed over, and why. */
  #apply({ things, marks }: Asked, landed: Landed, now: string): readonly Json[] {
    const wasHeld = this.#things.isHeld(this.#classId);
    if (landed.undoes) this.#undo(landed.undoes, landed);
    const before = this.#things.forgotten;
    const thingsPassed = this.#things.land(things, landed);
    if (this.#things.forgotten > before) this.#forget();
    const passedOver = [
      ...thingsPassed,
      ...marks.flatMap(({ edit, held }) => {
        const why = held ? this.#landMark(edit, held, landed, now) : 'gone';
        const { put: _put, ...named } = edit;
        return why ? [{ ...named, why }] : [];
      }),
    ];
    if (this.#things.isHeld(this.#classId)) return passedOver;
    const readings = this.#needs.classOf(this.#classId)?.readings;
    for (const { work, mark } of this.#marks.values()) {
      if (readings?.has(work)) continue;
      if (wasHeld) mark.giveHeld(landed, now);
      mark.giveOnSave(landed, now);
    }
    return passedOver;
  }

  #landMark(edit: MarkEdit, held: Held, by: Landed, now: string): string | null {
    if (held.part !== 'return') return this.#markOf(edit).land(held, by);
    if (!this.#things.isHeld(this.#classId)) return 'not held';
    const why = this.#markOf(edit).press(held.put === true, by, now);
    if (!why && held.put !== true) this.#things.confirmHeld(this.#classId, by);
    return why;
  }

  #markOf(edit: MarkEdit): DemoMark {
    const key = markKey(edit);
    const placed = this.#marks.get(key) ?? { student: edit.student, work: edit.work, mark: new DemoMark() };
    this.#marks.set(key, placed);
    return placed.mark;
  }

  /** Withdraws a change. If that was itself an Undo, what it had withdrawn stands again, and so on back. */
  #undo(first: string, by: Landed): void {
    let isWithdrawn = true;
    let change = this.#changes.get(first);
    while (change) {
      const { id, undoes } = change.landed;
      change.landed.isWithdrawn = isWithdrawn;
      for (const { mark } of this.#marks.values()) mark.resettle(id, by);
      this.#things.resettle(id, by);
      change = undoes ? this.#changes.get(undoes) : undefined;
      isWithdrawn = !isWithdrawn;
    }
  }
}

/** The row or box a part is about. */
const namedIn = ({ criterion, competency, checkbox }: PartOf): readonly string[] =>
  [criterion, competency, checkbox].filter(id => id !== undefined);

const makesIt = (classId: ClassId, changes: readonly Sent[]): boolean =>
  changes.some(({ edits }) =>
    edits.some(edit => 'thing' in edit && edit.id === classId && edit.part === 'here' && edit.put === true),
  );

export function demoServer(needs: Needs): Server {
  const classes = new Map<ClassId, HeldClass>();
  const open = (classId: ClassId): HeldClass => {
    const held = classes.get(classId) ?? new HeldClass(classId, needs);
    classes.set(classId, held);
    return held;
  };
  return {
    async exchange({ device, classId, since, changes }) {
      if (!classes.has(classId) && !needs.classOf(classId) && !makesIt(classId, changes)) {
        throw new Error('not your class');
      }
      const held = open(classId);
      const outcomes = changes.map(change => held.land(change, device));
      const { number, wholeAfter } = held;
      const whole = since === null || since > number || since < wholeAfter;
      return { number, whole, outcomes, ...held.since(whole ? null : since) };
    },
    async classes() {
      const ids = new Set([...needs.classIds(), ...classes.keys()]);
      return [...ids].flatMap((id): ClassRow[] => {
        const row = open(id).row();
        return row ? [{ ...row, role: 'owner' }] : [];
      });
    },
  };
}
