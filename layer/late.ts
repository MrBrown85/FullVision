// What got no good answer, and when each is to be tried again. Each has its own time: what becomes of another doesn't move
// it, but for all of them together when there is no answer to anything.

/** Milliseconds between tries: each twice the last, up to the longest. */
const FIRST_WAIT = 1000;
const LONGEST_WAIT = 30_000;

export interface Trouble {
  readonly failure: unknown;
  /** When the first of the tries that failed began. */
  readonly since: number;
}
interface Waiting extends Trouble {
  readonly wait: number;
  readonly due: number;
  /** Counts up, so the one tried longest ago can be told. */
  readonly turn: number;
}

export class Late<Key> {
  readonly #now: () => number;
  readonly #all = new Map<Key, Waiting>();
  #turns = 0;

  constructor(now: () => number) {
    this.#now = now;
  }

  failed(key: Key, failure: unknown, begun: number): void {
    const was = this.#all.get(key);
    const wait = was ? Math.min(was.wait * 2, LONGEST_WAIT) : FIRST_WAIT;
    const since = was?.since ?? begun;
    this.#all.set(key, { failure, since, wait, due: this.#now() + wait, turn: (this.#turns += 1) });
  }

  came(key: Key): void {
    this.#all.delete(key);
  }

  has = (key: Key): boolean => this.#all.has(key);

  /** Somebody asks for it now, so its time has come. */
  hurry(key: Key): void {
    const was = this.#all.get(key);
    if (was) this.#all.set(key, { ...was, due: 0 });
  }

  /** There is no answer to anything: they are tried again together, not each on its own. */
  together(): void {
    const due = Math.max(...[...this.#all.values()].map(each => each.due));
    for (const [key, was] of this.#all) this.#all.set(key, { ...was, due });
  }

  /** Whether it may be tried now. A due time out of reach was set by a clock since put right. */
  isDue = (key: Key): boolean => {
    const left = (this.#all.get(key)?.due ?? 0) - this.#now();
    return left <= 0 || left > LONGEST_WAIT;
  };

  /** Milliseconds until the first of them is due. Null when nothing is late. */
  next(): number | null {
    if (!this.#all.size) return null;
    const left = Math.min(...[...this.#all.values()].map(({ due }) => due)) - this.#now();
    return Math.min(Math.max(left, 0), LONGEST_WAIT);
  }

  /** The one that failed least comes first, as it may be back, and then the one tried longest ago. */
  inOrder(keys: readonly Key[]): readonly Key[] {
    const place = (key: Key): number => (this.#all.get(key)?.wait ?? 0) * 1e9 + (this.#all.get(key)?.turn ?? 0);
    return [...keys].sort((a, b) => place(a) - place(b));
  }

  troubles = (): readonly Trouble[] => [...this.#all.values()];
}
