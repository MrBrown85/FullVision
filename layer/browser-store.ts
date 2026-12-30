// The store in a browser: IndexedDB, one database for each account. Every tab reads and writes the same one, tells the
// others when it has, and takes turns to send.
import { openNotes } from './at-once.ts';
import type { Notes } from './at-once.ts';
import type { ClassId, FileId, TeacherId } from './ids.ts';
import type { Change, ClassRow, MarkState, Refusal } from './change.ts';
import type { KeptClass, KeptFile, Landing, Store } from './store.ts';

interface MarkRow {
  readonly classId: ClassId;
  readonly key: string;
  readonly mark: MarkState;
}

interface RefusalRow extends Refusal {
  readonly classId: ClassId;
  readonly id: string;
}

/** What a request finds. Only this file writes the store, so what comes back is the type that went in. */
const done = <T>(request: IDBRequest): Promise<T> =>
  new Promise((resolve, reject) => {
    // oxlint-disable-next-line typescript/no-unsafe-argument -- IndexedDB types everything it reads as any
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Settles once everything asked of it is on the device, or none of it is. */
const written = (work: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    work.oncomplete = () => resolve();
    work.onabort = () => reject(work.error);
  });

function openDatabase(name: string): Promise<IDBDatabase> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- this is the one place the new layer keeps data
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => {
    const database = request.result;
    database.createObjectStore('about');
    database.createObjectStore('classes');
    database.createObjectStore('marks', { keyPath: ['classId', 'key'] });
    // By class too, so the list of them can be read without the files themselves.
    database.createObjectStore('files', { keyPath: ['classId', 'id'] }).createIndex('id', 'id', { unique: true });
    database.createObjectStore('waiting', { autoIncrement: true }).createIndex('id', 'id', { unique: true });
    database.createObjectStore('refused', { keyPath: ['classId', 'id'] });
  };
  return done(request);
}

async function deviceId(database: IDBDatabase): Promise<string> {
  const work = database.transaction('about', 'readwrite', { durability: 'strict' });
  const about = work.objectStore('about');
  const known: unknown = await done(about.get('device'));
  if (typeof known === 'string') return known;
  const made = crypto.randomUUID();
  about.put(made, 'device');
  await written(work);
  return made;
}

const ofClass = (classId: ClassId): IDBKeyRange => IDBKeyRange.bound([classId], [classId, []]);

class BrowserStore implements Store {
  readonly device: string;
  readonly #database: IDBDatabase;
  readonly #name: string;
  readonly #tabs: BroadcastChannel;
  readonly #notes: Notes;
  /** Until this ends nothing done here is written. Null once it has. */
  #held: Promise<unknown> | null;

  constructor(database: IDBDatabase, name: string, device: string, held: Promise<unknown> | null) {
    this.#held = held;
    held?.then(() => (this.#held = null)).catch(() => undefined);
    this.device = device;
    this.#database = database;
    this.#name = name;
    this.#tabs = new BroadcastChannel(name);
    this.#notes = openNotes(name);
    // Signing out in another tab deletes it, which waits for every tab to let go.
    database.onversionchange = () => database.close();
  }

  async glance(classId: ClassId): Promise<Pick<KeptClass, 'number' | 'waiting'>> {
    const work = this.#database.transaction(['classes', 'waiting']);
    const [number, waiting] = await Promise.all([
      done<number | undefined>(work.objectStore('classes').get(classId)),
      done<Change[]>(work.objectStore('waiting').getAll()),
    ]);
    return { number: number ?? null, waiting: waiting.filter(change => change.classId === classId) };
  }

  async load(classId: ClassId): Promise<KeptClass> {
    const work = this.#database.transaction(['classes', 'marks', 'waiting', 'refused']);
    const [number, rows, waiting, refused] = await Promise.all([
      done<number | undefined>(work.objectStore('classes').get(classId)),
      done<MarkRow[]>(work.objectStore('marks').getAll(ofClass(classId))),
      done<Change[]>(work.objectStore('waiting').getAll()),
      done<RefusalRow[]>(work.objectStore('refused').getAll(ofClass(classId))),
    ]);
    return {
      number: number ?? null,
      marks: Object.fromEntries(rows.map(({ key, mark }) => [key, mark])),
      waiting: waiting.filter(change => change.classId === classId),
      refused: refused.sort((one, other) => one.change.madeAt - other.change.madeAt),
    };
  }

  async add(change: Change): Promise<void> {
    if (this.#held) await this.#held;
    this.#notes.note(change); // before anything waits
    await this.#write(change);
    this.#tabs.postMessage(change.classId);
  }

  async #write(change: Change): Promise<void> {
    const { classId, inPlaceOf } = change;
    const stores = inPlaceOf ? ['waiting', 'refused', 'files'] : 'waiting';
    const work = this.#database.transaction(stores, 'readwrite', { durability: 'strict' });
    for (const id of inPlaceOf?.changes ?? []) work.objectStore('refused').delete([classId, id]);
    for (const id of inPlaceOf?.files ?? []) work.objectStore('files').delete([classId, id]);
    const row = work.objectStore('waiting').add(change);
    // It has it already: another tab opened, and found the note.
    row.onerror = event => row.error?.name === 'ConstraintError' && event.preventDefault();
    await written(work);
    this.#notes.drop(change.id);
  }

  /** What the app was closed on last time, before it was written. */
  async takeNotes(): Promise<void> {
    await Promise.all(this.#notes.left().map(change => this.#write(change)));
  }

  async land({ classId, number, marks, whole, answered, refused }: Landing): Promise<void> {
    const stores = ['classes', 'marks', 'waiting', 'refused'];
    const work = this.#database.transaction(stores, 'readwrite', { durability: 'strict' });
    const rows = work.objectStore('marks');
    if (whole) rows.delete(ofClass(classId));
    for (const [key, mark] of Object.entries(marks)) rows.put({ classId, key, mark } satisfies MarkRow);
    work.objectStore('classes').put(number, classId);
    const waiting = work.objectStore('waiting');
    for (const id of answered) {
      const found = waiting.index('id').getKey(id);
      found.onsuccess = () => found.result !== undefined && waiting.delete(found.result);
    }
    for (const { change, why } of refused)
      work.objectStore('refused').put({ classId, id: change.id, change, why } satisfies RefusalRow);
    await written(work);
    this.#tabs.postMessage(classId);
  }

  async dropRefused(classId: ClassId, ids: readonly string[]): Promise<void> {
    if (this.#held) await this.#held;
    const work = this.#database.transaction('refused', 'readwrite');
    for (const id of ids) work.objectStore('refused').delete([classId, id]);
    await written(work);
    this.#tabs.postMessage(classId);
  }

  countRefused = (): Promise<number> =>
    done<number>(this.#database.transaction('refused').objectStore('refused').count());

  async classes(): Promise<readonly ClassRow[]> {
    const about = this.#database.transaction('about').objectStore('about');
    return (await done<readonly ClassRow[] | undefined>(about.get('class list'))) ?? [];
  }

  async keepClasses(rows: readonly ClassRow[]): Promise<void> {
    const work = this.#database.transaction('about', 'readwrite');
    work.objectStore('about').put(rows, 'class list');
    await written(work);
  }

  async classesWaiting(): Promise<readonly ClassId[]> {
    const waiting = await done<Change[]>(this.#database.transaction('waiting').objectStore('waiting').getAll());
    return [...new Set(waiting.map(change => change.classId))];
  }

  async classesHeld(): Promise<readonly ClassId[]> {
    const held = await done<IDBValidKey[]>(this.#database.transaction('classes').objectStore('classes').getAllKeys());
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a class's own id is what its number is kept under
    return held as ClassId[];
  }

  async keepFiles(files: readonly KeptFile[]): Promise<void> {
    if (this.#held) await this.#held;
    const work = this.#database.transaction('files', 'readwrite', { durability: 'strict' });
    for (const file of files) work.objectStore('files').put(file);
    await written(work);
  }

  async files(): Promise<readonly Pick<KeptFile, 'id' | 'classId'>[]> {
    const kept = this.#database.transaction('files').objectStore('files');
    return (await done<[ClassId, FileId][]>(kept.getAllKeys())).map(([classId, id]) => ({ classId, id }));
  }

  async file(id: FileId): Promise<KeptFile | null> {
    const kept = this.#database.transaction('files').objectStore('files').index('id');
    return (await done<KeptFile | undefined>(kept.get(id))) ?? null;
  }

  async dropFile(id: FileId): Promise<void> {
    if (this.#held) await this.#held;
    const work = this.#database.transaction('files', 'readwrite');
    const found = work.objectStore('files').index('id').getKey(id);
    found.onsuccess = () => found.result !== undefined && work.objectStore('files').delete(found.result);
    await written(work);
  }

  onOtherTab(hear: (classId: ClassId) => void): () => void {
    const heard = ({ data }: MessageEvent<ClassId>) => hear(data);
    this.#tabs.addEventListener('message', heard);
    return () => this.#tabs.removeEventListener('message', heard);
  }

  asOnlySender<T>(send: () => Promise<T>): Promise<T> {
    return navigator.locks.request(`${this.#name} sender`, send);
  }
}

const nameFor = (teacherId: TeacherId): string => `fullvision ${teacherId}`;

/** Opens this browser's store for one account. `held`: until it ends, what is done waits in this page alone, and goes with it. */
export async function browserStore(teacherId: TeacherId, held: Promise<unknown> | null = null): Promise<Store> {
  const name = nameFor(teacherId);
  const database = await openDatabase(name);
  const store = new BrowserStore(database, name, await deviceId(database), held);
  await store.takeNotes().catch(() => undefined); // no room now: the notes stay for the next time
  return store;
}

/** Takes an account's data off this browser, for Sign Out. What waits to be sent goes too, so ask first. */
export async function forgetAccount(teacherId: TeacherId): Promise<void> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- it is this file's own database
  await done(indexedDB.deleteDatabase(nameFor(teacherId)));
  openNotes(nameFor(teacherId)).forget();
}

/** The name of every account whose data this browser has. Each is made of its teacher's id. */
export async function accountsHere(): Promise<readonly string[]> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- they are this file's own databases
  return (await indexedDB.databases()).flatMap(({ name }) => (name && isAccounts(name) ? [name] : []));
}

/** Nobody is signed in here: every account's classes go from this browser, so none is left on a shared computer. What had yet
    to be sent stays for that teacher's next sign-in. */
export async function forgetClasses(): Promise<void> {
  for (const name of await accountsHere()) {
    const database = await openDatabase(name);
    const work = database.transaction(['classes', 'marks', 'about'], 'readwrite');
    for (const store of ['classes', 'marks']) work.objectStore(store).clear();
    work.objectStore('about').delete('class list');
    await written(work);
    database.close();
  }
}
/** Not Demo Mode's, which are nobody's. */
const isAccounts = (name: string): boolean => /^fullvision [\da-f]{8}-/.test(name);
