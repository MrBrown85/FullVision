// How long the server is given for one thing asked of it. With no answer in that time it is taken to give none, so a
// request that hangs holds up nothing for good. What was cut off may be in all the same: a change sent again counts once.

/** The largest class made up for the tests is 3.3 MB, less than a sixth of that as it is sent, and comes in about 10 seconds
    on a slow phone's connection. */
const LIMIT = 30_000;
/** One cut off is given twice as long the next time, up to this: on slower internet still, it comes in the end. */
const LONGEST = 120_000;

/** What is left of that once something else waits to go: a mark in another class isn't kept two minutes by one that hangs. */
const WHILE_OTHERS_WAIT = 5_000;

/** How often each has been cut off since it last came. */
const cuts = new Map<string, number>();

/** Those on their way that were cut off the last time. */
const slow = new Map<string, () => void>();
/** Something else waits to go: what was cut off before is soon cut off again. The first time, each has its whole limit. */
export const makeWay = (): void => slow.forEach(hurry => hurry());

export class CutOff extends Error {
  readonly took: number;
  constructor(took: number) {
    super('The server gave no answer in time.');
    this.took = took;
  }
}

/** `key` is what is asked for: the limit grows for that alone. */
export async function inTime<T>(key: string, ask: (cut?: AbortSignal) => Promise<T>): Promise<T> {
  const before = cuts.get(key) ?? 0;
  const limit = Math.min(LIMIT * 2 ** before, LONGEST);
  // The iPhone app's engine has none: there the request is left to itself, and what it says is not heard.
  const cut = typeof AbortController === 'function' ? new AbortController() : null;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const late = new Promise<never>((_, reject) => {
    const stopIn = (milliseconds: number, times: number): void => {
      const stop = (): void => {
        cuts.set(key, times);
        reject(new CutOff(limit)); // before the request says it was cut
        cut?.abort();
      };
      timers.push(setTimeout(stop, milliseconds));
    };
    stopIn(limit, before + 1);
    if (before) slow.set(key, () => stopIn(WHILE_OTHERS_WAIT, before));
  });
  try {
    const answer = await Promise.race([ask(cut?.signal), late]);
    cuts.delete(key);
    return answer;
  } finally {
    slow.delete(key);
    timers.forEach(clearTimeout);
  }
}
