// One mark as the database settles it, for Demo Mode: every edit is kept, and the newest whose change is not undone
// stands, unless a newer Clear that covers it does (database/functions/mark-stand.sql, mark-return.sql).
import { isAlike, isSame, partKey } from '../change.ts';
import type { Held, Json, MarkState } from '../change.ts';
import { copyOf, isCleared, isEverGiven, openRevision, withNote } from '../view.ts';

/** A change that has landed. */
export interface Landed {
  readonly id: string;
  readonly madeAt: number;
  readonly undoes: string | undefined;
  /** The class's number when it landed. Null: it was refused. */
  readonly number: number | null;
  /** Undone, and not brought back since. */
  isWithdrawn: boolean;
}

interface Line {
  readonly held: Held;
  readonly by: Landed;
}
interface Stood {
  readonly held: Held;
  readonly madeAt: number;
  readonly changeId: string;
  readonly number: number | null;
}
interface Given {
  readonly returned: MarkState['returned'];
  readonly pressedAt: number;
  readonly changeId: string;
  readonly number: number | null;
}

const isClear = ({ part }: Held): boolean => part === 'cleared' || part === 'cleared_all';
const seenIn = ({ seenAt }: MarkState['returned']): { seenAt?: string } => (seenAt ? { seenAt } : {});
const isNewer = (a: Landed, b: Landed): boolean => a.madeAt > b.madeAt || (a.madeAt === b.madeAt && a.id > b.id);
const newestOf = (lines: readonly Line[]): Line | undefined =>
  lines.reduce<Line | undefined>((best, line) => (best && !isNewer(line.by, best.by) ? best : line), undefined);

export class DemoMark {
  #lines: readonly Line[] = [];
  #parts: ReadonlyMap<string, Stood> = new Map();
  #given: Given | null = null;

  /** One that was there before any change, with what its student has been given. */
  static from(parts: readonly Held[], returned: MarkState['returned'] | null, by: Landed): DemoMark {
    const mark = new DemoMark();
    for (const held of parts) mark.land(held, by);
    if (returned) mark.#given = { returned, pressedAt: by.madeAt, changeId: by.id, number: by.number };
    return mark;
  }

  /** One edit. Answers why it was passed over, or null. */
  land(held: Held, by: Landed): 'older' | null {
    const key = partKey(held);
    this.#lines = [...this.#lines.filter(line => line.by !== by || partKey(line.held) !== key), { held, by }];
    this.#restand(held, by);
    return isClear(held) || this.#parts.get(key)?.changeId === by.id ? null : 'older';
  }

  /** An edit that only says what already stands, so that an older one arriving after it doesn't count. */
  confirm(held: Held, by: Landed): void {
    this.#lines = [...this.#lines, { held, by }];
  }

  /** Settles again what a change did here, after it was undone or brought back. */
  resettle(change: string, by: Landed): void {
    for (const line of this.#lines) if (line.by.id === change) this.#restand(line.held, by);
  }

  /** Takes away the parts about a row that is gone for good. Answers whether there were any. */
  forget(isHere: (held: Held) => boolean): void {
    this.#lines = this.#lines.filter(line => isHere(line.held));
    this.#parts = new Map([...this.#parts].filter(([, { held }]) => isHere(held)));
  }

  /** Return or Take Back. Answers why it was passed over, or null. `hasMarks`: the student has marks on their work. */
  press(isReturn: boolean, by: Landed, now: string, hasMarks: boolean): string | null {
    const last = this.#given;
    const isOlder = last && (last.pressedAt > by.madeAt || (last.pressedAt === by.madeAt && last.changeId > by.id));
    if (isOlder) return 'older';
    const returned = last?.returned ?? {};
    if (isReturn) {
      // Something typed after the press was never looked at by whoever pressed it: it stays a Draft.
      const isChanged = [...this.#parts.values()].some(
        ({ held, madeAt }) => madeAt > by.madeAt && isEverGiven(held.part),
      );
      if (isChanged) return 'changed since';
      this.#write(this.#giveOver(returned, true, now), by.madeAt, by);
      return null;
    }
    const isSentBack = hasMarks || this.put('revision') !== null;
    if (returned.takenBackAt || (!returned.given && !isSentBack)) return 'not returned';
    this.#cancelRevision(by);
    this.#write(
      {
        ...(returned.given && { before: returned.given }),
        takenBackAt: new Date(by.madeAt).toISOString(),
        ...seenIn(returned),
      },
      by.madeAt,
      by,
    );
    return null;
  }

  /** What the student was asked to do again is off with a Take Back, unless that is over. */
  #cancelRevision(by: Landed): void {
    if (openRevision({ parts: this.#partsNow(), returned: {} })) this.land({ part: 'revision', put: null }, by);
  }

  /** Whether it was taken back after this moment. */
  isTakenBackSince = (moment: number): boolean =>
    Boolean(this.#given?.returned.takenBackAt) && (this.#given?.pressedAt ?? -Infinity) > moment;

  /** In a class that doesn't hold grades, what a change touched is given at once. */
  giveOnSave(by: Landed, now: string): void {
    const isTouched = [...this.#parts.values()].some(
      ({ held, number }) => number === by.number && isEverGiven(held.part),
    );
    if (!isTouched) return;
    const returned = this.#given?.returned ?? {};
    const pressedAt = Math.max(this.#given?.pressedAt ?? -Infinity, by.madeAt);
    this.#write(this.#giveOver(returned, Boolean(returned.takenBackAt), now), pressedAt, by);
  }

  /** When a class stops holding grades: what it held of this one is given, as a Return would. */
  giveHeld(by: Landed, now: string): void {
    const returned = this.#given?.returned ?? {};
    const isGiven = !returned.takenBackAt && isAlike(returned.given ?? [], this.#copy());
    if (isGiven) return;
    this.#write(this.#giveOver(returned, true, now), Math.max(this.#given?.pressedAt ?? -Infinity, by.madeAt), by);
  }

  #isBy(key: string, changes: readonly string[], { number }: Landed): boolean {
    const stood = this.#parts.get(key);
    return stood?.number === number && changes.includes(stood.changeId);
  }

  /** What the student has goes with a level put on a rubric's rows (fv.mark_return_follow, database/functions/mark-return.sql).
      `wroteIt`: the change and those it undoes or redoes. `about`: a row's competencies, or null when it is off the work. */
  followRows(wroteIt: readonly string[], by: Landed, about: (criterion: string) => readonly string[] | null): void {
    const given = this.#given?.returned.given;
    const copy = this.#copy();
    if (!this.#given || !given || !copy.length) return;
    const has = (part: Held['part'], competency: string | undefined, put: Json): boolean =>
      given.some(each => each.part === part && each.competency === competency && isSame(put, each.put));
    const mayAdd = ({ part, criterion = '', put }: Held): boolean => {
      const first = about(criterion)?.find(id => given.some(each => each.part === 'level' && each.competency === id));
      const isThere = given.some(each => each.part === part && each.criterion === criterion);
      return !isThere && first !== undefined && has(part, first, put);
    };
    const mayDrop = ({ part, criterion = '', put }: Held): boolean =>
      by.undoes !== undefined &&
      about(criterion) === null &&
      given.some(({ competency }) => competency !== undefined && has(part, competency, put));
    const lacks = (held: Held, all: readonly Held[]): boolean => !all.some(each => isAlike([each], [held]));
    const isOurs = (held: Held): boolean => held.criterion !== undefined && this.#isBy(partKey(held), wroteIt, by);
    const [added, dropped] = [copy.filter(held => lacks(held, given)), given.filter(held => lacks(held, copy))];
    if (!added.length && !dropped.length) return;
    if (!added.every(held => isOurs(held) && mayAdd(held))) return;
    if (!dropped.every(held => isOurs(held) && mayDrop(held))) return;
    this.#given = { ...this.#given, returned: { ...this.#given.returned, given: copy }, number: by.number };
  }

  /** A Note for the Report typed while the student has the grade as it is now goes with that grade. */
  noteReturned(by: Landed): void {
    if (this.#given && this.#parts.get('note/')?.number === by.number) {
      const returned = this.#withNote(this.#given.returned);
      if (returned.note !== this.#given.returned.note) this.#given = { ...this.#given, returned, number: by.number };
    }
  }

  /** Its parts changed since a number, the empty ones too. Null: every part with something in it. */
  partsSince(since: number | null): readonly Held[] {
    const all = [...this.#parts.values()];
    if (since === null) return all.flatMap(({ held }) => (held.put === null ? [] : [held]));
    return all.flatMap(({ held, number }) => ((number ?? 0) > since ? [held] : []));
  }

  /** When a grade was first given on it. Null: none was. */
  firstAt(): number | null {
    const given = this.#lines.filter(({ held }) => held.part === 'score' || held.part === 'level');
    return given.length ? Math.min(...given.map(({ by }) => by.madeAt)) : null;
  }

  /** When what stands in a part was put there. */
  putAt = (part: string): number => this.#parts.get(`${part}/`)?.madeAt ?? -Infinity;

  /** What would stand in a part once it is settled again. */
  standing = (part: string): Json =>
    newestOf(this.#lines.filter(({ held, by }) => !by.isWithdrawn && partKey(held) === `${part}/`))?.held.put ?? null;

  /** What stands in a part. */
  put = (part: string): Json => this.#parts.get(`${part}/`)?.held.put ?? null;

  returned = (): MarkState['returned'] => this.#given?.returned ?? {};

  returnedSince(since: number | null): MarkState['returned'] | null {
    return this.#given && (this.#given.number ?? 0) > (since ?? -1) ? this.#given.returned : null;
  }

  #restand(held: Held, by: Landed): void {
    if (!isClear(held)) return this.#stand(held, by);
    for (const stood of this.#parts.values()) {
      if (isCleared(held.part, stood.held.part)) this.#stand(stood.held, by);
    }
  }

  /** Settles the part `of` names. */
  #stand(of: Held, by: Landed): void {
    const live = this.#lines.filter(line => !line.by.isWithdrawn);
    const top = newestOf(live.filter(line => partKey(line.held) === partKey(of)));
    const clear = newestOf(
      live.filter(({ held }) => isClear(held) && held.put === true && isCleared(held.part, of.part)),
    );
    const isTop = top && !(clear && isNewer(clear.by, top.by));
    const from = isTop ? top.by : clear?.by;
    this.#parts = new Map(this.#parts).set(partKey(of), {
      held: { ...of, put: isTop ? top.held.put : null },
      madeAt: from?.madeAt ?? -Infinity,
      changeId: from?.id ?? by.id,
      number: by.number,
    });
  }

  #write(returned: MarkState['returned'], pressedAt: number, by: Landed): void {
    this.#given = { returned: this.#withNote(returned), pressedAt, changeId: by.id, number: by.number };
  }

  #withNote = (returned: MarkState['returned']): MarkState['returned'] =>
    withNote({ parts: this.#partsNow(), returned }).returned;

  #partsNow = (): MarkState['parts'] => Object.fromEntries(this.partsSince(null).map(held => [partKey(held), held]));

  #copy(): readonly Held[] {
    return copyOf({ parts: this.#partsNow(), returned: {} });
  }

  /** A copy of the mark as it is now. A Return shows any change as Updated; a save, only one to a grade already seen. */
  #giveOver(had: MarkState['returned'], isReturn: boolean, now: string): MarkState['returned'] {
    const { takenBackAt, ...kept } = had;
    const copy = this.#copy();
    if (had.given && isAlike(had.given, copy)) return kept;
    if (!copy.length) return seenIn(had);
    const given = { given: copy, returnedAt: now, ...seenIn(had) };
    const held = had.given ?? (takenBackAt ? had.before : undefined);
    if (!held || isAlike(held, copy)) return given;
    const isSeen = Boolean(had.seenAt && had.returnedAt && had.seenAt >= had.returnedAt);
    if (isReturn || isSeen) return { ...given, before: held, updatedAt: now };
    return had.before && !isAlike(had.before, copy) ? { ...given, before: had.before, updatedAt: now } : given;
  }
}
