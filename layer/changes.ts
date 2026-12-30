// The one list of waiting changes, and the one sender. A change shows at once, is kept on the device a moment later, and
// is sent in the order made. It comes off the list only when the server has answered for it.
import type { ClassId } from './ids.ts';
import { isSame, partKey, placeKey, wasAnswered } from './change.ts';
import type { Answer, Change, Edit, Json, MarkState, Refusal, Server, Touched } from './change.ts';
import { Late } from './late.ts';
import type { KeptClass, Store } from './store.ts';
import { isClearOf, layMark, mergeNews, touchedBy } from './view.ts';

/** The most changes in one request, so a month offline goes in pieces. */
const MOST_AT_ONCE = 100;

interface News {
  readonly classId: ClassId;
  /** The marks that may look different, by key. */
  readonly marks: readonly string[];
  /** Some of it was not done here: it came from the server, or another tab. */
  readonly isElsewhere: boolean;
}

interface Saving {
  readonly waiting: number;
  /** Something was refused, or there was no room to keep it: the sync dot shows a problem. */
  readonly hasProblem: boolean;
  /** Something was not kept on this device: it has no room, or won't take it. */
  readonly isDeviceFull: boolean;
}

interface More extends Pick<Change, 'staysIfRefused' | 'handsIn' | 'inPlaceOf'> {
  /** What else it will have done, for the screen until then. */
  readonly also?: readonly Edit[];
}

export interface Changes {
  /** Reads what the device has of a class. True when it had been here before; send() brings the rest. */
  open(classId: ClassId): Promise<boolean>;
  /** One mark as the teacher sees it. The same object until it changes. */
  read(classId: ClassId, key: string): MarkState;
  /** The same, for what another list holds of a class that may not be open: this device's own changes over `stored`. */
  readOver(classId: ClassId, key: string, stored: MarkState | undefined): MarkState;
  /** The same list until something in the class changes. */
  keys(classId: ClassId): readonly string[];
  /** The classes open here. */
  opened(): readonly ClassId[];
  /** Makes a change, and answers with its id for Undo. */
  add(classId: ClassId, edits: readonly Edit[], more?: More): string;
  /** Whether the server has yet to answer for it. */
  isWaiting(classId: ClassId, id: string): boolean;
  /** What was done here to one mark that the server has yet to answer for, in the order made. */
  waitingOn(classId: ClassId, key: string): readonly Edit[];
  /** Those the server refused that stay until they are dealt with, the oldest first. */
  refused(classId: ClassId): readonly Refusal[];
  letGo(classId: ClassId, ids: readonly string[]): Promise<void>;
  /** Each part these changes did something to, in the order they did. */
  did(ids: readonly string[]): readonly Touched[];
  /** Whether a change of this device's own since the first of them, that still stands, wrote any of the same parts, even
      with the same mark: withdrawn, they would leave what that one put. */
  isWrittenOver(ids: readonly string[]): boolean;
  /** Whether anything this change left is still there. */
  stands(id: string): boolean;
  /** Undoes a change made since the app opened; undoing an Undo brings it back. Null: there is no such change. */
  undo(id: string): string | null;
  /** Sends what waits, for every class, and takes in what is new: in every class open here, or only in those `about`.
      Rejects when any class got no good answer. */
  send(about?: readonly ClassId[]): Promise<void>;
  /** Whether the server is known to have this, and not only this device. */
  isOnServer(classId: ClassId, key: string): boolean;
  /** These classes' news is wanted. `isNow`: also of one whose next try isn't due yet. */
  owe(about: readonly ClassId[], isNow?: boolean): void;
  /** Whether it has something to send, or its news was wanted and hasn't come since. */
  isOwed(classId: ClassId): boolean;
  /** Asks the server about the next class that is owed. False when there is none, or no answer to anything. */
  sendNext(): Promise<boolean>;
  readonly late: Late<ClassId>;
  saving(): Saving;
  onNews(hear: (news: News) => void): () => void;
}

interface Open {
  /** Replaced, never written to, whenever anything in the class changes. */
  kept: KeptClass;
  readonly seen: Map<string, MarkState>;
}

interface Needs {
  readonly server: Server;
  readonly store: Store;
  readonly now: () => number;
  readonly newId: () => string;
}

class OneList implements Changes {
  readonly #needs: Needs;
  readonly #classes = new Map<ClassId, Open>();
  readonly #made = new Map<string, Change>();
  /** Those of them taken back. */
  readonly #withdrawn = new Set<string>();
  readonly #ears = new Set<(news: News) => void>();
  readonly #keys = new WeakMap<KeptClass, readonly string[]>();
  /** Changes not on the device yet, or that it had no room for. They are sent all the same. */
  readonly #unkept = new Set<string>();
  readonly #owed = new Set<ClassId>();
  readonly late: Late<ClassId>;
  /** The classes are being gone through. `isSilent`: the last one asked about gave no answer. */
  #round: { isSilent: boolean } | null = null;
  #hasProblem = false;
  #isDeviceFull = false;
  #keeping: Promise<unknown> = Promise.resolve();

  constructor(needs: Needs) {
    this.#needs = needs;
    this.late = new Late(needs.now);
    needs.store.onOtherTab(classId => {
      this.#reload(classId).catch(() => (this.#hasProblem = true));
    });
  }

  async open(classId: ClassId): Promise<boolean> {
    const kept = await this.#needs.store.load(classId);
    if (!this.#classes.has(classId)) this.#classes.set(classId, { kept, seen: new Map() });
    return kept.number !== null;
  }

  readOver(classId: ClassId, key: string, stored: MarkState | undefined): MarkState {
    const { marks = {}, waiting = [] } = this.#classes.get(classId)?.kept ?? {};
    return layMark(key, marks[key] ?? stored, waiting);
  }

  read(classId: ClassId, key: string): MarkState {
    const { seen, kept } = this.#at(classId);
    const mark = seen.get(key) ?? layMark(key, kept.marks[key], kept.waiting);
    seen.set(key, mark);
    return mark;
  }

  keys(classId: ClassId): readonly string[] {
    const { kept } = this.#at(classId);
    const keys = this.#keys.get(kept) ?? [...new Set([...Object.keys(kept.marks), ...kept.waiting.flatMap(shownKeys)])];
    this.#keys.set(kept, keys);
    return keys;
  }

  add(classId: ClassId, edits: readonly Edit[], { also = [], ...more }: More = {}): string {
    const touched = edits.flatMap(edit => touchedBy(this.read(classId, placeKey(edit)), edit));
    return this.#put({
      id: this.#needs.newId(),
      classId,
      madeAt: this.#needs.now(),
      edits,
      shows: [...edits, ...also],
      touched,
      ...more,
    });
  }

  isWaiting = (classId: ClassId, id: string): boolean => this.#at(classId).kept.waiting.some(each => each.id === id);
  waitingOn = (classId: ClassId, key: string): readonly Edit[] =>
    this.#at(classId)
      .kept.waiting.flatMap(({ edits }) => edits)
      .filter(edit => placeKey(edit) === key);
  refused = (classId: ClassId): readonly Refusal[] => this.#at(classId).kept.refused;

  async letGo(classId: ClassId, ids: readonly string[]): Promise<void> {
    await this.#needs.store.dropRefused(classId, ids);
    this.#forget(classId, ids);
  }

  /** The store has these refused ones no more. */
  #forget(classId: ClassId, ids: readonly string[]): void {
    const open = this.#at(classId);
    open.kept = { ...open.kept, refused: open.kept.refused.filter(({ change }) => !ids.includes(change.id)) };
    this.#tell(classId, []);
  }

  opened = (): readonly ClassId[] => [...this.#classes.keys()];

  did = (ids: readonly string[]): readonly Touched[] => ids.flatMap(id => this.#made.get(id)?.touched ?? []);

  isWrittenOver(ids: readonly string[]): boolean {
    const all = [...this.#made.values()];
    const since = all.slice(all.findIndex(({ id }) => id === ids[0]) + 1);
    const later = since.filter(({ id }) => !ids.includes(id) && !this.#withdrawn.has(id)).flatMap(({ edits }) => edits);
    return this.did(ids).some(({ edit }) =>
      later.some(
        each => placeKey(each) === placeKey(edit) && (partKey(each) === partKey(edit) || isClearOf(each, edit.part)),
      ),
    );
  }

  stands(id: string): boolean {
    const target = this.#made.get(id);
    return Boolean(target?.touched.some(({ edit }) => isSame(this.#partNow(target.classId, edit), edit.put)));
  }

  undo(id: string): string | null {
    const target = this.#made.get(id);
    if (!target) return null;
    const { classId } = target;
    // Only what still shows what the change left there. Newer work stays.
    const shows = target.touched
      .filter(({ edit }) => isSame(this.#partNow(classId, edit), edit.put))
      .map(({ edit, was }) => ({ ...edit, put: was }));
    const touched = shows.map(edit => ({ edit, was: this.#partNow(classId, edit) }));
    // An Undo undone puts back what it had withdrawn, and so on back, as the server does.
    let isOff = true;
    for (let back: Change | undefined = target; back; back = this.#made.get(back.undoes ?? '')) {
      if (isOff) this.#withdrawn.add(back.id);
      else this.#withdrawn.delete(back.id);
      isOff = !isOff;
    }
    const { newId, now } = this.#needs;
    return this.#put({ id: newId(), classId, madeAt: now(), undoes: id, edits: [], shows, touched });
  }

  async send(about: readonly ClassId[] = this.opened()): Promise<void> {
    this.owe(about, true);
    while (await this.sendNext());
    const faults = this.late.troubles().map(({ failure }) => failure);
    if (faults.length) throw faults.find(wasAnswered) ?? faults[0];
  }

  isOnServer = (classId: ClassId, key: string): boolean =>
    Object.keys(this.#classes.get(classId)?.kept.marks[key]?.parts ?? {}).length > 0;

  owe(about: readonly ClassId[], isNow = false): void {
    for (const classId of about) {
      this.#owed.add(classId);
      if (isNow) this.late.hurry(classId);
    }
  }

  isOwed = (classId: ClassId): boolean => this.#owed.has(classId);

  async sendNext(): Promise<boolean> {
    await this.#keeping;
    const { store } = this.#needs;
    if (!this.#round) this.owe(await store.classesWaiting());
    const round = (this.#round ??= { isSilent: false });
    // The turn is given up after each class: another tab's marks don't wait for all of this one's.
    const isMore = await store.asOnlySender(async () => {
      const classId = this.#nextUp();
      return classId !== undefined && this.#ask(classId, round);
    });
    if (!isMore) this.#round = null;
    return isMore;
  }

  /** What is to be sent goes before what is only asked for, and before a class that failed the last time. */
  #nextUp(): ClassId | undefined {
    const all = [...this.#owed].filter(this.late.isDue);
    const isFirst = (id: ClassId): boolean => !this.late.has(id) && Boolean(this.#classes.get(id)?.kept.waiting.length);
    return all.find(isFirst) ?? this.late.inOrder(all)[0];
  }

  /** False after two running with no answer: that is no internet, or no server, and the rest would get none either. */
  async #ask(classId: ClassId, round: { isSilent: boolean }): Promise<boolean> {
    const begun = this.#needs.now();
    this.#owed.delete(classId);
    try {
      if (await this.#exchange(classId)) this.#owed.add(classId);
      this.late.came(classId);
      round.isSilent = false;
    } catch (failure) {
      this.#owed.add(classId);
      this.late.failed(classId, failure, begun);
      const wasSilent = round.isSilent;
      round.isSilent = !wasAnswered(failure);
      if (wasSilent && round.isSilent) {
        this.late.together();
        return false;
      }
    }
    return true;
  }

  saving(): Saving {
    const all = [...this.#classes.values()];
    const waiting = all.reduce((sum, { kept }) => sum + kept.waiting.length, 0);
    const hasProblem = this.#hasProblem || all.some(({ kept }) => kept.refused.length > 0);
    return { waiting, hasProblem, isDeviceFull: this.#isDeviceFull };
  }

  onNews(hear: (news: News) => void): () => void {
    this.#ears.add(hear);
    return () => void this.#ears.delete(hear);
  }

  #at(classId: ClassId): Open {
    const open = this.#classes.get(classId);
    if (!open) throw new Error('This class is not open yet.');
    return open;
  }

  #partNow(classId: ClassId, edit: Edit): Json {
    return touchedBy(this.read(classId, placeKey(edit)), edit)[0]?.was ?? null;
  }

  #tell(classId: ClassId, marks: readonly string[], isElsewhere = false): void {
    for (const key of marks) this.#classes.get(classId)?.seen.delete(key);
    for (const hear of this.#ears) hear({ classId, marks, isElsewhere });
  }

  #put(change: Change): string {
    const open = this.#at(change.classId);
    this.#made.set(change.id, change);
    open.kept = { ...open.kept, waiting: [...open.kept.waiting, change] };
    this.#unkept.add(change.id);
    this.#owed.add(change.classId);
    // Asked now, not once the one before it is kept: the app may close before that.
    const kept = this.#needs.store
      .add(change)
      .then(() => {
        this.#unkept.delete(change.id);
        if (change.inPlaceOf) this.#forget(change.classId, change.inPlaceOf.changes);
      })
      .catch(() => (this.#hasProblem = this.#isDeviceFull = true));
    this.#keeping = Promise.all([this.#keeping, kept]);
    this.#tell(change.classId, [...new Set(shownKeys(change))]);
    return change.id;
  }

  #unkeptIn = (classId: ClassId): readonly Change[] =>
    (this.#classes.get(classId)?.kept.waiting ?? []).filter(change => this.#unkept.has(change.id));

  /** What the device holds of a class, with what it had no room for. The marks are read again only if a tab moved on. */
  async #stored(classId: ClassId): Promise<KeptClass> {
    const { store } = this.#needs;
    const glance = await store.glance(classId);
    const kept = this.#classes.get(classId)?.kept;
    const isSameNumber = kept !== undefined && kept.number === glance.number;
    const { marks } = isSameNumber ? kept : await store.load(classId);
    const known = new Set(glance.waiting.map(change => change.id));
    const more = this.#unkeptIn(classId).filter(change => !known.has(change.id));
    return { number: glance.number, marks, waiting: [...glance.waiting, ...more], refused: kept?.refused ?? [] };
  }

  /** Another tab changed the class: takes what it kept, and holds on to what this tab has not kept yet. */
  async #reload(classId: ClassId): Promise<void> {
    if (!this.#classes.has(classId)) return;
    await this.#keeping;
    const loaded = await this.#needs.store.load(classId);
    const open = this.#at(classId);
    const before = this.keys(classId);
    open.kept = { ...loaded, waiting: [...loaded.waiting, ...this.#unkeptIn(classId)] };
    this.#tell(classId, [...new Set([...before, ...this.keys(classId)])], true);
  }

  /** One request for a class. Answers whether there is more to send. */
  async #exchange(classId: ClassId): Promise<boolean> {
    const { server, store, now } = this.#needs;
    const stored = await this.#stored(classId);
    const sent = stored.waiting.slice(0, MOST_AT_ONCE);
    const changes = sent.map(({ id, madeAt, undoes, edits }) => {
      const age = Math.max(0, now() - madeAt);
      return undoes ? { id, age, undoes, edits } : { id, age, edits };
    });
    const answer = await server.exchange({ device: store.device, classId, since: stored.number, changes });
    await this.#land(stored, classId, sent, answer);
    return stored.waiting.length > sent.length;
  }

  /** Takes in an answer. It builds on what the store holds, since another tab may have sent and heard more than this. */
  async #land(stored: KeptClass, classId: ClassId, sent: readonly Change[], answer: Answer): Promise<void> {
    const { number, whole, outcomes } = answer;
    const marks = mergeNews(stored.marks, answer);
    const answered = outcomes.map(outcome => outcome.id);
    for (const id of answered) this.#unkept.delete(id);
    const refusals = refusalsIn(sent, outcomes);
    const refused = refusals.filter(({ change }) => change.staysIfRefused);
    if (refusals.length > refused.length) this.#hasProblem = true;
    const changed = Object.fromEntries(Object.entries(marks).filter(([key, mark]) => stored.marks[key] !== mark));
    await this.#needs.store.land({ classId, number, whole, marks: changed, answered, refused });
    const open = this.#classes.get(classId);
    if (!open) return;
    const isBehind = whole || open.kept.number !== stored.number;
    const waiting = open.kept.waiting.filter(change => !answered.includes(change.id));
    open.kept = { number, marks, waiting, refused: [...open.kept.refused, ...refused] };
    const news = isBehind ? [...open.seen.keys(), ...Object.keys(marks)] : Object.keys(changed);
    const own = sent.flatMap(shownKeys);
    this.#tell(classId, [...new Set([...news, ...own])], isBehind || news.some(key => !own.includes(key)));
  }
}

const refusalsIn = (sent: readonly Change[], outcomes: Answer['outcomes']): readonly Refusal[] =>
  outcomes.flatMap(outcome => {
    if (outcome.is !== 'refused') return [];
    const change = sent.find(({ id }) => id === outcome.id);
    return change ? [{ change, why: outcome.why }] : [];
  });

const shownKeys = (change: Change): readonly string[] => change.shows.map(placeKey);

export const openChanges = (needs: Needs): Changes => new OneList(needs);
