// Demo Mode's server: answers `exchange` in the page by the rules of the new database (database/functions/exchange.sql).
// The database's own tests hold it to them. It keeps nothing: a page opened again starts from the sample class.
import { markKey } from '../change.ts';
import type { Answer, Edit, Held, Json, PartOf, Server } from '../change.ts';
import type { AssessmentId, ClassId, StudentId } from '../ids.ts';
import { keptFrom, Refused } from './kept.ts';
import { DemoMark } from './mark.ts';
import type { Landed } from './mark.ts';

/** What the stand-in needs to know of a class. The other parts of Demo Mode's server answer it. */
interface DemoClass {
  /** Every student, assessment, criterion, competency and checkbox in it, those in Recently Deleted too. */
  readonly ids: ReadonlySet<string>;
  /** The benchmark assessments, which are never returned. */
  readonly readings: ReadonlySet<string>;
  /** Whether it keeps grades back until they are returned. */
  readonly isHeld: boolean;
}

interface Needs {
  readonly classOf: (classId: ClassId) => DemoClass | undefined;
  readonly now: () => number;
}

type Sent = Parameters<Server['exchange']>[0]['changes'][number];
type Outcome = Answer['outcomes'][number];

/** The longest a change can have waited on a device: 180 days. */
const OLDEST = 180 * 24 * 3_600_000;
/** The least time between two changes of one device, in milliseconds. */
const STEP = 0.001;

interface Asked {
  readonly edit: Edit;
  readonly held: Held | null;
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
  readonly #needs: Needs;
  #clock = 0;
  readonly #marks = new Map<string, Placed>();
  readonly #changes = new Map<string, { readonly landed: Landed; readonly outcome: Outcome }>();
  readonly #lastMadeAt = new Map<string, number>();

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  land({ id, age, undoes, edits }: Sent, device: string, room: DemoClass): Outcome {
    const known = this.#changes.get(id);
    if (known) return known.outcome;
    // Forward with every change, as the database's finer clock is.
    const now = Math.max(this.#clock + STEP, this.#needs.now());
    this.#clock = now;
    const waited = Math.min(Math.max(age, 0), OLDEST);
    const madeAt = Math.max((this.#lastMadeAt.get(device) ?? -Infinity) + STEP, now - waited);
    this.#lastMadeAt.set(device, madeAt);

    const asked = read(edits, room);
    if (asked) this.number += 1;
    const landed: Landed = { id, madeAt, undoes, number: asked ? this.number : null, isWithdrawn: false };
    const outcome: Outcome = asked
      ? { id, is: 'done', passedOver: this.#apply(asked, landed, room, new Date(now).toISOString()) }
      : { id, is: 'refused', why: 'not possible' };
    this.#changes.set(id, { landed, outcome });
    return outcome;
  }

  /** Takes away the marks of what is gone for good. */
  forget({ ids }: DemoClass): void {
    let isAnyGone = false;
    for (const [key, { student, work, mark }] of this.#marks) {
      const isHere = ids.has(student) && ids.has(work);
      isAnyGone = mark.forget(held => isHere && namedIn(held).every(id => ids.has(id))) || isAnyGone;
      if (!isHere) this.#marks.delete(key);
    }
    if (!isAnyGone) return;
    this.number += 1;
    this.wholeAfter = this.number;
  }

  since(number: number | null): Pick<Answer, 'marks' | 'returns'> {
    const all = [...this.#marks.values()];
    return {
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

  /** Does what a change asks. Answers the edits that were passed over, and why. */
  #apply(asked: readonly Asked[], landed: Landed, { isHeld, readings }: DemoClass, now: string): readonly Json[] {
    if (landed.undoes) this.#undo(landed.undoes, landed);
    const passedOver = asked.flatMap(({ edit, held }) => {
      const why = held ? this.#landOne(edit, held, landed, { isHeld, now }) : 'gone';
      const { put: _put, ...named } = edit;
      return why ? [{ ...named, why }] : [];
    });
    if (!isHeld) {
      for (const { work, mark } of this.#marks.values()) if (!readings.has(work)) mark.giveOnSave(landed, now);
    }
    return passedOver;
  }

  #landOne(edit: Edit, held: Held, by: Landed, { isHeld, now }: { isHeld: boolean; now: string }): string | null {
    if (held.part === 'return' && !isHeld) return 'not held';
    const mark = this.#markOf(edit);
    return held.part === 'return' ? mark.press(held.put === true, by, now) : mark.land(held, by);
  }

  #markOf(edit: Edit): DemoMark {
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
      change = undoes ? this.#changes.get(undoes) : undefined;
      isWithdrawn = !isWithdrawn;
    }
  }
}

/** The row or box a part is about. */
const namedIn = ({ criterion, competency, checkbox }: PartOf): readonly string[] =>
  [criterion, competency, checkbox].filter(id => id !== undefined);

/** What each edit would keep: null when what it is about is gone. Null for them all: the change is refused. */
function read(edits: readonly Edit[], { ids }: DemoClass): readonly Asked[] | null {
  try {
    return edits.map(edit => {
      const isHere = [edit.student, edit.work, ...namedIn(edit)].every(id => ids.has(id));
      return { edit, held: isHere ? keptFrom(edit) : null };
    });
  } catch (error) {
    if (error instanceof Refused) return null;
    throw error;
  }
}

export function demoServer(needs: Needs): Server {
  const classes = new Map<ClassId, HeldClass>();
  return {
    async exchange({ device, classId, since, changes }) {
      const room = needs.classOf(classId);
      if (!room) throw new Error('not your class');
      const held = classes.get(classId) ?? new HeldClass(needs);
      classes.set(classId, held);
      held.forget(room);
      const outcomes = changes.map(change => held.land(change, device, room));
      const { number, wholeAfter } = held;
      const whole = since === null || since > number || since < wholeAfter;
      return { number, whole, outcomes, ...held.since(whole ? null : since) };
    },
  };
}
