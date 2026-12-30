// The one list of waiting changes, and the one sender. A change shows at once, is kept on the device a moment later, and
// is sent in the order made. It comes off the list only when the server has answered for it.
import { isOwnFault, restsOnAny, setAside, settleAside, shownIn, sortWaiting, wholeIn, isLetGoBy } from './aside.ts';
import type { ClassId } from './ids.ts';
import { isSame, placeKey, wasAnswered } from './change.ts';
import type { Answer, Change, Edit, Json, MarkState, Refusal, Server } from './change.ts';
import type { KeptClass, Store } from './store.ts';
import { layMark, mergeNews, touchedBy } from './view.ts';

/** The most changes in one request, so a month offline goes in pieces. */
const MOST_AT_ONCE = 100;
/** How often the server's passing trouble may meet one change alone before it is taken for the change's own fault. */
const MOST_TRIES = 5;
/** How long one that is aside waits before it is tried again. */
const TRY_AGAIN = 600_000;

interface News {
  readonly classId: ClassId;
  /** The marks that may look different, by key. */
  readonly marks: readonly string[];
  /** Some of it was not done here: it came from the server, or another tab. */
  readonly isElsewhere: boolean;
}

interface Saving {
  readonly waiting: number;
  /** Something was refused, or can't be taken, or there was no room to keep it: the sync dot shows a problem. */
  readonly hasProblem: boolean;
  /** Something was not kept on this device: it has no room, or won't take it. */
  readonly isDeviceFull: boolean;
}

interface More {
  /** What else it will have done, for the screen until then. */
  readonly also?: readonly Edit[];
  /** The server's No doesn't end it: `refused` has it until `letGo`. */
  readonly staysIfRefused?: true;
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
  /** Those the server refused that stay until they are dealt with, the oldest first. */
  refused(classId: ClassId): readonly Refusal[];
  letGo(classId: ClassId, ids: readonly string[]): Promise<void>;
  /** Whether anything this change left is still there. */
  stands(id: string): boolean;
  /** Undoes a change made since the app opened; undoing an Undo brings it back. Null: there is no such change. */
  undo(id: string): string | null;
  /** Sends what waits, for every class, and takes in what is new: in every class open here, or only in those `about`.
      Rejects when the server gave no answer. */
  send(about?: readonly ClassId[]): Promise<void>;
  /** Has the next send try those the server couldn't take, however lately they were. */
  tryAside(): void;
  /** Whether nothing that can go now says anything of this mark or thing, which the server doesn't have. */
  isAside(classId: ClassId, key: string): boolean;
  saving(): Saving;
  onNews(hear: (news: News) => void): () => void;
}

interface Open {
  /** Replaced, never written to, whenever anything in the class changes. */
  kept: KeptClass;
  readonly seen: Map<string, MarkState>;
}

type Stored = KeptClass & { readonly classId: ClassId };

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
  readonly #ears = new Set<(news: News) => void>();
  readonly #keys = new WeakMap<KeptClass, readonly string[]>();
  /** Changes not on the device yet, or that it had no room for. They are sent all the same. */
  readonly #unkept = new Set<string>();
  /** How often each change has met the server's passing trouble on its own. */
  readonly #tries = new Map<string, number>();
  /** When each that is aside was last tried. */
  readonly #triedAt = new Map<string, number>();
  /** Those let go, as others had covered them, for an Undo of either. */
  readonly #letGo = new Map<string, Change>();
  #hasProblem = false;
  #isDeviceFull = false;
  #keeping: Promise<unknown> = Promise.resolve();

  constructor(needs: Needs) {
    this.#needs = needs;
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

  add(classId: ClassId, edits: readonly Edit[], { also = [], staysIfRefused }: More = {}): string {
    const touched = edits.flatMap(edit => touchedBy(this.read(classId, placeKey(edit)), edit));
    return this.#put({
      id: this.#needs.newId(),
      classId,
      madeAt: this.#needs.now(),
      edits,
      shows: [...edits, ...also],
      touched,
      ...(staysIfRefused && { staysIfRefused }),
    });
  }

  isWaiting = (classId: ClassId, id: string): boolean => this.#at(classId).kept.waiting.some(each => each.id === id);
  refused = (classId: ClassId): readonly Refusal[] => this.#at(classId).kept.refused;

  async letGo(classId: ClassId, ids: readonly string[]): Promise<void> {
    await this.#needs.store.dropRefused(classId, ids);
    const open = this.#at(classId);
    open.kept = { ...open.kept, refused: open.kept.refused.filter(({ change }) => !ids.includes(change.id)) };
    this.#tell(classId, []);
  }

  opened = (): readonly ClassId[] => [...this.#classes.keys()];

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
    for (const change of this.#letGo.values()) {
      if (!isLetGoBy(change, id)) continue;
      this.#letGo.delete(change.id);
      this.#put(shownIn(change, shows));
    }
    const touched = shows.map(edit => ({ edit, was: this.#partNow(classId, edit) }));
    const { newId, now } = this.#needs;
    return this.#put({ id: newId(), classId, madeAt: now(), undoes: id, edits: [], shows, touched });
  }

  async send(about: readonly ClassId[] = this.opened()): Promise<void> {
    await this.#keeping;
    const { store } = this.#needs;
    const faults: unknown[] = [];
    await store.asOnlySender(async () => {
      for (const classId of new Set([...about, ...this.#unkeptClasses(), ...(await store.classesWaiting())])) {
        try {
          await this.#sendClass(classId);
          await this.#sendAside(classId);
        } catch (failure) {
          // A class the server can't do keeps none of the others back.
          if (!wasAnswered(failure)) throw failure;
          faults.push(failure);
        }
      }
    });
    if (faults.length) throw faults[0];
  }

  tryAside = (): void => this.#triedAt.clear();

  isAside(classId: ClassId, key: string): boolean {
    const { kept } = this.#at(classId);
    return !kept.marks[key] && !kept.waiting.some(change => !change.aside && shownKeys(change).includes(key));
  }

  saving(): Saving {
    const all = [...this.#classes.values()];
    const waiting = all.reduce((sum, { kept }) => sum + kept.waiting.length, 0);
    const hasProblem =
      this.#hasProblem || all.some(({ kept }) => kept.refused.length > 0 || kept.waiting.some(({ aside }) => aside));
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
    // Asked now, not once the one before it is kept: the app may close before that.
    const kept = this.#needs.store
      .add(change)
      .then(() => this.#unkept.delete(change.id))
      .catch(() => (this.#hasProblem = this.#isDeviceFull = true));
    this.#keeping = Promise.all([this.#keeping, kept]);
    this.#tell(change.classId, [...new Set(shownKeys(change))]);
    return change.id;
  }

  #unkeptClasses = (): readonly ClassId[] => this.opened().filter(classId => this.#unkeptIn(classId).length);

  #unkeptIn = (classId: ClassId): readonly Change[] =>
    (this.#classes.get(classId)?.kept.waiting ?? []).filter(change => this.#unkept.has(change.id));

  /** What the device holds of a class, with what it had no room for. The marks are read again only if a tab moved on. */
  async #stored(classId: ClassId): Promise<Stored> {
    const { store } = this.#needs;
    const glance = await store.glance(classId);
    const kept = this.#classes.get(classId)?.kept;
    const isSameNumber = kept !== undefined && kept.number === glance.number;
    const { marks } = isSameNumber ? kept : await store.load(classId);
    const known = new Set(glance.waiting.map(change => change.id));
    const more = this.#unkeptIn(classId).filter(change => !known.has(change.id));
    return {
      classId,
      number: glance.number,
      marks,
      waiting: [...glance.waiting, ...more],
      refused: kept?.refused ?? [],
    };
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

  /** Sends what can go of a class, and takes in what is new. One the server can't take is found, by asking again for half
      of them and half again, and set aside; then it throws, once the rest are in. */
  async #sendClass(classId: ClassId): Promise<void> {
    const faults: unknown[] = [];
    let most = MOST_AT_ONCE;
    for (let isMore = true; isMore;) {
      const stored = await this.#stored(classId);
      const { ready, resting } = sortWaiting(stored.waiting, stored.marks);
      const sent = ready.slice(0, most);
      try {
        await this.#exchange(stored, sent, resting);
        isMore = ready.length > sent.length;
      } catch (failure) {
        const [first] = sent;
        if (!first || !wasAnswered(failure)) throw failure;
        const isFound = sent.length === 1 && this.#isAtFault(first, failure);
        // Asked with none of them. No answer to that either: it is the class or the server, and they wait as they are.
        await this.#exchange(stored, [], isFound ? [first] : []);
        if (sent.length === 1 && !isFound) throw failure;
        if (isFound) faults.push(failure);
        most = isFound ? MOST_AT_ONCE : Math.ceil(sent.length / 2);
      }
    }
    if (faults.length) throw faults[0];
  }

  #isAtFault({ id }: Change, failure: unknown): boolean {
    const tries = (this.#tries.get(id) ?? 0) + 1;
    this.#tries.set(id, tries);
    if (!isOwnFault(failure) && tries < MOST_TRIES) return false;
    this.#triedAt.set(id, this.#needs.now());
    return true;
  }

  /** Tries those aside again, each alone, oldest first. One that needs another waits until that is in. */
  async #sendAside(classId: ClassId): Promise<void> {
    const isAside = ({ aside }: Change): boolean => aside !== undefined;
    for (const { id } of (await this.#stored(classId)).waiting.filter(isAside)) {
      const stored = await this.#stored(classId);
      const place = stored.waiting.findIndex(change => change.id === id);
      const change = stored.waiting[place];
      const isDue = this.#needs.now() - (this.#triedAt.get(id) ?? -Infinity) >= TRY_AGAIN;
      if (!change || !isDue || restsOnAny(change, stored.waiting.slice(0, place).filter(isAside))) continue;
      try {
        // As a device of its own: this one's changes are all dated after what it sent before, and it may be far older.
        await this.#exchange(stored, [change], [], id);
      } catch (failure) {
        if (!wasAnswered(failure)) throw failure;
        this.#triedAt.set(id, this.#needs.now());
      }
    }
  }

  /** One request for a class. */
  async #exchange(
    stored: Stored,
    sent: readonly Change[],
    moved: readonly Change[],
    device = this.#needs.store.device,
  ): Promise<void> {
    const { server, now } = this.#needs;
    const { classId } = stored;
    const changes = sent.map(({ id, madeAt, undoes, edits }) => {
      const age = Math.max(0, now() - madeAt);
      return undoes ? { id, age, undoes, edits } : { id, age, edits };
    });
    const answer = await server.exchange({ device, classId, since: stored.number, changes });
    await this.#land(stored, sent, moved, answer);
  }

  /** Takes in an answer. It builds on what the store holds, since another tab may have sent and heard more than this.
      `put`: those that wait on, and are aside from now. */
  async #land(stored: Stored, sent: readonly Change[], put: readonly Change[], answer: Answer): Promise<void> {
    const { classId } = stored;
    const { number, whole, outcomes } = answer;
    const marks = mergeNews(stored.marks, answer);
    const refusals = refusalsIn(sent, outcomes);
    const refused = refusals.filter(({ change }) => change.staysIfRefused);
    if (refusals.length > refused.length) this.#hasProblem = true;
    const aside = put.map(change => setAside(change, marks));
    const waited = stored.waiting.map(change => aside.find(({ id }) => id === change.id) ?? change);
    const { gone, moved } = settleAside(waited, wholeIn(outcomes), marks);
    const answered = [...outcomes, ...gone].map(({ id }) => id);
    for (const id of answered) for (const list of [this.#unkept, this.#tries, this.#triedAt]) list.delete(id);
    for (const change of gone) this.#letGo.set(change.id, change);
    const now = [...moved, ...aside.filter(change => !moved.some(({ id }) => id === change.id))];
    const changed = Object.fromEntries(Object.entries(marks).filter(([key, mark]) => stored.marks[key] !== mark));
    await this.#needs.store.land({ classId, number, whole, marks: changed, answered, refused, moved: now });
    const open = this.#classes.get(classId);
    if (!open) return;
    const isBehind = whole || open.kept.number !== stored.number;
    const waiting = open.kept.waiting
      .filter(change => !answered.includes(change.id))
      .map(change => now.find(({ id }) => id === change.id) ?? change);
    open.kept = { number, marks, waiting, refused: [...open.kept.refused, ...refused] };
    const news = isBehind ? [...open.seen.keys(), ...Object.keys(marks)] : Object.keys(changed);
    const redone = stored.waiting.filter(({ id }) => [...gone, ...now].some(each => each.id === id));
    const own = [...sent, ...redone].flatMap(shownKeys);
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
