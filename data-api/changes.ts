// The one signal that says something changed. React and Swift both listen to it. Everything the data layer saves, loads
// or renames passes here, whoever caused it: this screen, another tab, or the server.
import { fieldsOf, textOf } from './check.ts';
import { hearData, v2Queue } from './layer.ts';
import { isSame } from './same.ts';

/** A new item's local id is now the server's. A screen that holds the old id takes the new one. */
interface Moved {
  readonly from: string;
  readonly to: string;
}

export interface News {
  /** Something a screen reads: marks, students, settings. Read again. */
  readonly data: boolean;
  /** Where the saves are, which the sync dot shows. */
  readonly saving: boolean;
  readonly moved: readonly Moved[];
}

const listeners = new Set<(news: News) => void>();
let version = 0;
let waiting: { data: boolean; saving: boolean; moved: Moved[] } | null = null;

/** Hears of every change until the function it answers with is called. Changes made together are told once. */
export function onChange(listener: (news: News) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Goes up at each change to the data. Two reads at one version give the same answer. */
export const dataVersion = (): number => version;

function note(change: { data?: true; saving?: true; moved?: Moved }): void {
  if (change.data) version += 1;
  if (!waiting) {
    waiting = { data: false, saving: false, moved: [] };
    queueMicrotask(tell);
  }
  waiting.data ||= change.data === true;
  waiting.saving ||= change.saving === true;
  if (change.moved) waiting.moved.push(change.moved);
}

function tell(): void {
  const news = waiting;
  waiting = null;
  if (news) for (const listener of listeners) tellOne(listener, news);
}

/** One screen that fails keeps the news from no other. Its failure is raised again on its own, for Sentry. */
function tellOne(listener: (news: News) => void, news: News): void {
  try {
    listener(news);
  } catch (failure) {
    queueMicrotask(() => {
      throw failure;
    });
  }
}

/** For a choice the data layer keeps without saving it, such as the term on screen. */
export const noteChoice = (): void => note({ data: true });

/** A read kept until the data changes. A screen gets the same object back for as long as the answer says the same thing,
 * through changes to anything else, so it draws again only for what it shows. */
export function kept<A extends readonly (string | readonly string[])[], T>(read: (...ids: A) => T): (...ids: A) => T {
  let answers = new Map<string, { readonly answer: T }>();
  let before = answers;
  let at = version;
  return (...ids) => {
    if (at !== version) {
      before = answers;
      answers = new Map();
      at = version;
    }
    const key = ids.map(String).join('|');
    const had = answers.get(key);
    if (had) return had.answer;
    const [answer, last] = [read(...ids), before.get(key)];
    const now = last && isSame(last.answer, answer) ? last : { answer };
    answers.set(key, now);
    return now.answer;
  };
}

hearData(what => note(what === 'data' ? { data: true } : { saving: true }));
v2Queue.subscribe(() => note({ saving: true }));
document.addEventListener('fv:id-rekeyed', event => {
  const { from, to } = fieldsOf('detail' in event ? event.detail : null);
  note({ data: true, moved: { from: textOf(from), to: textOf(to) } });
});
