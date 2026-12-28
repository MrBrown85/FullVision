// Demo Mode's server: answers `exchange` in the page by the rules of the new database (database/functions/exchange.sql).
// The database's own tests hold it to them. It keeps nothing: a page opened again starts from the sample class.
import { markKey } from '../change.ts';
import type { Answer, ClassRow, Edit, Held, Json, MarkEdit, PartOf, Server, ThingEdit, ThingRow } from '../change.ts';
import type { FileDoor } from '../files.ts';
import type { AssessmentId, BulletinId, ClassId, PrintedId, StudentId } from '../ids.ts';
import { DemoReaders, studentReads } from './notes.ts';
import { isFixed } from '../report-fields.ts';
import { keptFrom, Refused } from './kept.ts';
import { DemoMark } from './mark.ts';
import type { Landed } from './mark.ts';
import { groupsOn } from '../teams.ts';
import { fieldsFrom } from '../things.ts';
import { checkThing, DemoThings } from './things.ts';
import { checkWork, demoFiles } from './work.ts';

/** The class and everything in it that `fields.ts` has, as the page opens. */
interface DemoClass {
  readonly things: readonly ThingRow[];
}

interface Needs {
  readonly classIds: () => readonly ClassId[];
  readonly classOf: (classId: ClassId) => DemoClass | undefined;
  /** Whether this is a teacher's own place, and no class: layer/own.ts. */
  readonly isOwn: (id: string) => boolean;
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
  /** The changes that this one's Undo takes away, or brings back. */
  readonly withdrawn: readonly string[];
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
  readonly #readers = new DemoReaders();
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

    const asked = this.#read(edits, undoes);
    if (typeof asked !== 'string') this.number += 1;
    const landed: Landed = {
      id,
      madeAt,
      undoes,
      number: typeof asked === 'string' ? null : this.number,
      isWithdrawn: false,
    };
    const outcome: Outcome =
      typeof asked === 'string'
        ? { id, is: 'refused', why: asked }
        : { id, is: 'done', passedOver: this.#apply(asked, landed, now) };
    this.#changes.set(id, { landed, outcome });
    return outcome;
  }

  /** Takes away the marks of what is gone for good, and every device takes the class again. */
  #forget(): void {
    this.#readers.forget(this.#has);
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
      things: this.#things.since(number),
      marks: all.flatMap(({ student, work, mark }) => {
        const parts = mark.partsSince(number);
        const first = mark.firstAt();
        const firstDay = first === null ? null : this.#things.dayOn(work, this.#classId, first);
        return parts.length ? [{ student, work, parts, ...(firstDay && { firstDay }) }] : [];
      }),
      returns: all.flatMap(({ student, work, mark }) => {
        const returned = mark.returnedSince(number);
        return returned ? [{ ...returned, student, work }] : [];
      }),
    };
  }

  #has = (id: string): boolean => this.#things.has(id);

  /** What each edit would do, or why the change is refused. */
  #read(edits: readonly Edit[], undoes: string | undefined): Asked | string {
    let withdrawn: readonly string[] = [];
    const [things, marks]: [ThingEdit[], Asked['marks'][number][]] = [[], []];
    try {
      for (const edit of edits) {
        if ('thing' in edit) {
          checkThing(edit, this.#classId);
          if (edit.thing === 'class' && this.#needs.isOwn(edit.id)) throw new Refused();
          if (isFixed(edit.thing, edit.part) && this.#has(edit.id)) throw new Refused();
          things.push(edit);
        } else {
          const isHere = [edit.student, edit.work, ...namedIn(edit)].every(this.#has);
          marks.push({ edit, held: isHere ? keptFrom(edit) : null });
        }
      }
      checkWork(this.#things.rows, things);
      if (undoes) withdrawn = this.#withdraw(undoes);
    } catch (error) {
      if (error instanceof Refused) return error.message;
      throw error;
    }
    return { things, marks, withdrawn };
  }

  /** Does what a change asks. Answers the edits that were passed over, and why. */
  #apply({ things, marks, withdrawn }: Asked, landed: Landed, moment: number): readonly Json[] {
    const now = new Date(moment).toISOString();
    const wasHeld = this.#things.isHeld(this.#classId);
    for (const change of withdrawn) this.#resettle(change, landed);
    const before = this.#things.forgotten;
    const thingsPassed = this.#things.land(things, landed, moment);
    if (this.#things.forgotten > before) this.#forget();
    const passedOver = [
      ...thingsPassed,
      ...marks.flatMap(({ edit, held }) => {
        const why = held ? this.#landMark(edit, held, landed, now) : 'gone';
        const { put: _put, ...named } = edit;
        return why ? [{ ...named, why }] : [];
      }),
    ];
    if (!this.#things.isHeld(this.#classId)) this.#giveAll(wasHeld, landed, now);
    for (const { mark } of this.#marks.values()) mark.noteReturned(landed);
    return passedOver;
  }

  #giveAll(wasHeld: boolean, landed: Landed, now: string): void {
    this.#things.giveMarkups(null, landed);
    for (const { work, mark } of this.#marks.values()) {
      if (this.#things.isReading(work)) continue;
      if (wasHeld) mark.giveHeld(landed, now);
      mark.giveOnSave(landed, now);
    }
  }

  #landMark(edit: MarkEdit, held: Held, by: Landed, now: string): string | null {
    const isOver = held.part === 'revision' && held.put !== null && this.#markOf(edit).isTakenBackSince(by.madeAt);
    if (isOver) return 'older';
    if (held.part !== 'return') return this.#markOf(edit).land(held, by);
    if (!this.#things.isHeld(this.#classId)) return 'not held';
    const why = this.#markOf(edit).press(held.put === true, by, now, this.#things.hasMarks(this.#handinsOf(edit)));
    if (!why && held.put === true) this.#things.giveMarkups(this.#handinsOf(edit), by);
    if (!why && held.put !== true) this.#things.confirmHeld(this.#classId, by);
    return why;
  }

  #handinsOf = ({ student, work }: Pick<MarkEdit, 'student' | 'work'>): readonly string[] =>
    this.#things
      .rows('handin')
      .filter(({ put }) => put('student') === student && put('work') === work)
      .map(({ id }) => id);

  /** What a student sends, or the server itself writes. */
  take(rows: readonly ThingRow[]): void {
    const now = Math.max(this.#clock + STEP, this.#needs.now());
    this.#clock = now;
    this.number += 1;
    const by: Landed = { id: '', madeAt: now, undoes: undefined, number: this.number, isWithdrawn: false };
    for (const row of rows) this.#things.take(row, by);
  }

  pages = (ids: readonly string[]) => this.#things.pages(ids);

  see(bulletin: BulletinId, student: StudentId, reaction: string | null): void {
    this.#readers.see(bulletin, student, { seenAt: new Date(this.#needs.now()).toISOString(), reaction });
  }

  readers = (bulletins: readonly BulletinId[]) => this.#readers.all(bulletins);

  /** What a student's page may read that isn't their marks: fv.student_reads. */
  studentReads = (student: StudentId) =>
    studentReads(student, {
      rows: this.#things.rows,
      readers: this.#readers,
      today: this.#things.dayAt(this.#classId, this.#needs.now()),
      isTakenBack: work => Boolean(this.#marks.get(`${student}/${work}`)?.mark.returned().takenBackAt),
    });

  /** The starters its observations began with. */
  starters = (): readonly Json[] =>
    this.#things
      .rows('observation')
      .filter(({ put }) => put('here') === true && put('starter') !== null)
      .map(({ put }) => put('starter'));

  file = (id: string) => this.#things.rows('file').find(each => each.id === id);

  /** What a student may see of the marking of one piece of their work: fv.student_has. */
  studentHas(student: StudentId, work: AssessmentId): StudentHas {
    const mark = this.#marks.get(markKey({ student, work }))?.mark;
    const { given = null, before = null, returnedAt = null, updatedAt = null, takenBackAt } = mark?.returned() ?? {};
    const piece = this.#things.rows('assessment').find(({ id }) => id === work)?.put;
    const isHidden = Boolean(takenBackAt) || piece?.('showsMarkup') === false || this.#isWithheld(student, work);
    const senders = this.#sendersFor(student, work, piece).filter(
      each => each === student || !this.#isWithheld(each, work),
    );
    const isIn = (id: string) => this.#things.rows('handin').some(each => each.id === id && each.put('here') === true);
    const handins = senders.flatMap(each => this.#handinsOf({ student: each, work })).filter(isIn);
    const marks = this.#things.rows('markup').flatMap(({ id, put }): StudentHas['marks'] => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the student's copy, a part no device can name
      const theirs = put('given' as Held['part']);
      const isTheirs = theirs !== null && handins.some(id => id === put('handin'));
      return isTheirs ? [{ id, handin: put('handin'), file: put('file'), put: theirs }] : [];
    });
    return {
      given,
      before: updatedAt ? before : null,
      returnedAt,
      updatedAt,
      marks: isHidden ? [] : marks,
      revision: takenBackAt ? null : (mark?.put('revision') ?? null),
    };
  }

  #isWithheld(student: StudentId, work: AssessmentId): boolean {
    const status = this.#marks.get(markKey({ student, work }))?.mark.put('status');
    return status === 'missing' || status === 'excused';
  }

  /** Those whose hand-ins are this student's too: on work a group hands in together, the group. */
  #sendersFor(student: StudentId, work: AssessmentId, piece: ((field: string) => Json) | undefined) {
    if (!piece) return [student];
    const teams = this.#things.rows('team').filter(({ put }) => put('work') === work);
    const isOnRoster = (id: StudentId) =>
      this.#things.rows('student').some(each => each.id === id && each.put('here') === true);
    const on = groupsOn(
      fieldsFrom('assessment', piece),
      teams.map(({ put }) => fieldsFrom('team', put)),
      isOnRoster,
    );
    return on.find(({ members, isTogether }) => isTogether && members.includes(student))?.members ?? [student];
  }

  #markOf(edit: MarkEdit): DemoMark {
    const key = markKey(edit);
    const placed = this.#marks.get(key) ?? { student: edit.student, work: edit.work, mark: new DemoMark() };
    this.#marks.set(key, placed);
    return placed.mark;
  }

  /** Withdraws a change. If that was itself an Undo, what it had withdrawn stands again, and so on back. Refused, and
      nothing is withdrawn, when work that came in since is in the place of what would be put back. */
  #withdraw(first: string): readonly string[] {
    const chain: Landed[] = [];
    let change = this.#changes.get(first);
    while (change) {
      chain.push(change.landed);
      change = change.landed.undoes ? this.#changes.get(change.landed.undoes) : undefined;
    }
    const was = chain.map(({ isWithdrawn }) => isWithdrawn);
    for (const [place, landed] of chain.entries()) landed.isWithdrawn = place % 2 === 0;
    try {
      checkWork(this.#things.standing, null);
    } catch (error) {
      for (const [place, landed] of chain.entries()) landed.isWithdrawn = was[place] === true;
      throw error;
    }
    return chain.map(({ id }) => id);
  }

  #resettle(change: string, by: Landed): void {
    for (const { mark } of this.#marks.values()) mark.resettle(change, by);
    this.#things.resettle(change, by);
  }
}

/** The row or box a part is about, or the question and the try. */
const namedIn = ({ criterion, competency, checkbox, try: tried, question }: PartOf): readonly string[] =>
  [criterion, competency, checkbox, tried, question].filter(id => id !== undefined);

const makesIt = (classId: ClassId, changes: readonly Sent[]): boolean =>
  changes.some(({ edits }) =>
    edits.some(edit => 'thing' in edit && edit.id === classId && edit.part === 'here' && edit.put === true),
  );

interface StudentHas {
  readonly given: Json | readonly Held[];
  readonly before: Json | readonly Held[];
  readonly returnedAt: string | null;
  readonly updatedAt: string | null;
  readonly marks: readonly { readonly id: string; readonly handin: Json; readonly file: Json; readonly put: Json }[];
  readonly revision: Json;
}

interface DemoServer extends Server {
  /** A student has seen a bulletin, and may have left a reaction. */
  see(classId: ClassId, seen: { bulletin: BulletinId; student: StudentId; reaction: string | null }): void;
  readers(classId: ClassId, bulletins: readonly BulletinId[]): Promise<ReturnType<DemoReaders['all']>>;
  /** How many observations in these classes began with each starter. */
  starterUses(classIds: readonly ClassId[]): Readonly<Record<string, number>>;
  /** What a student's page may read that isn't their marks. */
  studentReads(classId: ClassId, student: StudentId): ReturnType<typeof studentReads>;
  readonly door: FileDoor;
  /** A stored file. */
  stored(name: string): Blob | undefined;
  /** The pages of what was printed, by their ids. */
  pages(classId: ClassId, ids: readonly PrintedId[]): Promise<Readonly<Record<string, string>>>;
  /** Puts in what a student sends. */
  take(classId: ClassId, rows: readonly ThingRow[]): void;
  /** What a student may see of the marking of one piece of their work. */
  studentHas(classId: ClassId, student: StudentId, work: AssessmentId): StudentHas;
}

export function demoServer(needs: Needs): DemoServer {
  const classes = new Map<ClassId, HeldClass>();
  const open = (classId: ClassId): HeldClass => {
    const held = classes.get(classId) ?? new HeldClass(classId, needs);
    classes.set(classId, held);
    return held;
  };
  const files = demoFiles(id => classes.get(id), needs.now);
  return {
    door: files,
    stored: name => files.stored(name),
    pages: async (classId, ids) => open(classId).pages(ids),
    see: (classId, { bulletin, student, reaction }) => open(classId).see(bulletin, student, reaction),
    readers: async (classId, bulletins) => open(classId).readers(bulletins),
    starterUses(classIds) {
      const uses: Record<string, number> = {};
      for (const id of classIds.flatMap(classId => open(classId).starters().map(String)))
        uses[id] = (uses[id] ?? 0) + 1;
      return uses;
    },
    studentReads: (classId, student) => open(classId).studentReads(student),
    take: (classId, rows) => open(classId).take(rows),
    studentHas: (classId, student, work) => open(classId).studentHas(student, work),
    async exchange({ device, classId, since, changes }) {
      const isKnown = classes.has(classId) || needs.classOf(classId) || needs.isOwn(classId);
      if (!isKnown && !makesIt(classId, changes)) {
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
