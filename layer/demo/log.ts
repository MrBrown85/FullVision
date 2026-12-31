// What a visitor has done in Demo Mode, kept in their browser: the server is put together again from it when the page is
// opened, and every tab reads the same one. Gone with Reset Demo Data, and on leaving.
import type { Server } from '../change.ts';
import type { ClassId, FileId } from '../ids.ts';
import type { CardPress } from './cards.ts';
import type { Shelf } from './work.ts';

type Asked = Parameters<Server['exchange']>[0];

/** One thing the server was asked to do, and when. */
export type Entry = { readonly at: number; readonly classId: ClassId } & (
  | { readonly sent: Pick<Asked, 'device' | 'changes'> }
  | { readonly arrived: readonly FileId[] }
  | { readonly cards: CardPress }
);

export interface DemoLog {
  /** When this visitor's Demo Mode was first opened. */
  readonly opened: number;
  readonly shelf: Shelf;
  /** Those after this one, each with its number. The first is 1. */
  after(number: number): Promise<readonly (readonly [number, Entry])[]>;
  /** Answers with its number. */
  add(entry: Entry): Promise<number>;
  /** One tab at a time. */
  alone<T>(act: () => Promise<T>): Promise<T>;
}

const NAME = 'fullvision demo log';

const done = <T>(request: IDBRequest): Promise<T> =>
  new Promise((resolve, reject) => {
    // oxlint-disable-next-line typescript/no-unsafe-argument -- IndexedDB types everything it reads as any
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function openDatabase(): Promise<IDBDatabase> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- Demo Mode has no server, so what one would keep is here
  const request = indexedDB.open(NAME, 1);
  request.onupgradeneeded = () => {
    for (const store of ['about', 'files']) request.result.createObjectStore(store);
    request.result.createObjectStore('entries', { autoIncrement: true });
  };
  return done(request);
}

export async function openDemoLog(now: () => number): Promise<DemoLog> {
  const database = await openDatabase();
  // Reset in another tab deletes it, which waits for every tab to let go.
  database.onversionchange = () => database.close();
  const store = (name: string, mode: IDBTransactionMode = 'readonly') =>
    database.transaction(name, mode, { durability: 'strict' }).objectStore(name);
  const before = await done<number | undefined>(store('about').get('opened'));
  const opened = before ?? now();
  if (before === undefined) await done(store('about', 'readwrite').put(opened, 'opened'));
  return {
    opened,
    shelf: {
      get: name => done<Blob | undefined>(store('files').get(name)),
      put: (name, data) => done<IDBValidKey>(store('files', 'readwrite').put(data, name)).then(() => undefined),
    },
    async after(number) {
      const entries = store('entries');
      const range = IDBKeyRange.lowerBound(number, true);
      const [keys, all] = await Promise.all([
        done<number[]>(entries.getAllKeys(range)),
        done<Entry[]>(entries.getAll(range)),
      ]);
      return all.map((entry, at) => [keys[at] ?? 0, entry] as const);
    },
    add: entry => done<number>(store('entries', 'readwrite').add(entry)),
    alone: act => navigator.locks.request(NAME, act),
  };
}

export async function forgetDemoLog(): Promise<void> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- it is this file's own database
  await done(indexedDB.deleteDatabase(NAME));
}
