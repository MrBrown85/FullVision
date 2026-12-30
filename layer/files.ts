// Files on their way up. A file is kept on this device first, then the change that names it is made, and then it goes up on
// its own. This device's copy goes only when the server says it has the file whole.
import type { Changes } from './changes.ts';
import type { Fields } from './fields.ts';
import type { ClassId, FileId } from './ids.ts';
import { Late } from './late.ts';
import type { KeptFile, Store } from './store.ts';

/** Where the files are kept, and the server that is asked for them. Each throws whenever there is no answer. */
export interface FileDoor {
  /** Refused once the server has the file. */
  put(name: string, data: Blob): Promise<void>;
  /** Which of these the server has whole. */
  arrived(classId: ClassId, files: readonly FileId[]): Promise<readonly FileId[]>;
  get(name: string): Promise<Blob>;
}

export interface Files {
  /** Rejects when the device has no room for them: then nothing that names them is to be made. */
  keep(files: readonly KeptFile[]): Promise<void>;
  /** Sends the changes that wait, and then every file. Rejects when any didn't get an answer. `about`: as for changes. */
  send(about?: readonly ClassId[]): Promise<void>;
  /** Sends the files alone: those whose time has come, or with `isNow` every one. True when any arrived, and its class is
      owed the news of it. */
  putUp(isNow: boolean): Promise<boolean>;
  readonly late: Late<FileId>;
  /** From this device while it is still here, else from where it is kept. Rejects when it can't be had. */
  open(classId: ClassId, file: Opened, size: 'whole' | 'small'): Promise<Blob>;
  /** How many have yet to go up, of those that can, as last looked at. */
  left(): number;
  /** Whether it has yet to go up, or can't, as last looked at. */
  isLeft(id: FileId): boolean;
  /** Takes these off the device, though the server never had them. */
  drop(ids: readonly FileId[]): Promise<void>;
  /** Those still here. `isHeld`: the change that named it was refused, so it can't go up and stays here. */
  waiting(): Promise<readonly { readonly id: FileId; readonly classId: ClassId; readonly isHeld: boolean }[]>;
}

/** `storedAs`: a recording's part, whose sound can be in more than one. */
type Opened = Pick<Fields<'file'>, 'storedAs'> & { readonly id: FileId };

interface Needs {
  readonly changes: Changes;
  readonly store: Store;
  readonly door: FileDoor;
}

const fileName = (classId: ClassId, id: FileId): string => `${classId}/${id}`;
const smallName = (classId: ClassId, id: FileId): string => `${fileName(classId, id)}-small`;

/** The server answered, so it isn't the connection's fault. Passing: it goes up again. */
class NotWhole extends Error {
  readonly code = 'not whole';
  readonly status = 500;
}

class OpenFiles implements Files {
  readonly #needs: Needs;
  readonly late = new Late<FileId>(() => Date.now());
  /** Those here when last looked at. */
  #here: Awaited<ReturnType<Files['waiting']>> = [];

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  async keep(files: readonly KeptFile[]): Promise<void> {
    await this.#needs.store.keepFiles(files);
    this.#here = [...this.#here, ...files.map(({ id, classId }) => ({ id, classId, isHeld: false }))];
  }

  left = (): number => this.#here.filter(({ isHeld }) => !isHeld).length;
  isLeft = (id: FileId): boolean => this.#here.some(each => each.id === id);

  async drop(ids: readonly FileId[]): Promise<void> {
    for (const id of ids) {
      await this.#needs.store.dropFile(id);
      this.late.came(id);
    }
    await this.waiting();
  }

  async waiting(): ReturnType<Files['waiting']> {
    const { changes, store } = this.#needs;
    const all = await store.files();
    for (const classId of new Set(all.map(file => file.classId))) await changes.open(classId);
    this.#here = all.map(({ id, classId }) => ({ id, classId, isHeld: this.#isHeld(classId, id) }));
    return this.#here;
  }

  async open(classId: ClassId, { id, storedAs }: Opened, size: 'whole' | 'small'): Promise<Blob> {
    const kept = await this.#needs.store.file(id);
    const here = size === 'small' ? kept?.small : kept?.data;
    if (here) return here;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it is a stored file's name, as an id is
    const name = (storedAs ?? id) as FileId;
    return this.#needs.door.get(size === 'small' ? smallName(classId, name) : fileName(classId, name));
  }

  async send(about?: readonly ClassId[]): Promise<void> {
    const { changes } = this.#needs;
    const faults: unknown[] = [];
    const heard = (failure: unknown): void => void faults.push(failure);
    await changes.send(about).catch(heard);
    if (await this.putUp(true)) await changes.send([]).catch(heard);
    faults.push(...this.late.troubles().map(({ failure }) => failure));
    if (faults.length) throw faults[0];
  }

  async putUp(isNow: boolean): Promise<boolean> {
    if (isNow) for (const { id } of await this.waiting()) this.late.hurry(id);
    let hasNews = false;
    for (let next = await this.#nextUp(); next; next = await this.#nextUp()) {
      const { id, classId } = next;
      const begun = Date.now();
      try {
        await this.#sendOne(classId, id);
        this.late.came(id);
        this.#needs.changes.owe([classId]);
        hasNews = true;
      } catch (failure) {
        this.late.failed(id, failure, begun); // it keeps none of the others back
      }
    }
    return hasNews;
  }

  /** The server takes a file only once it has the change that names it. */
  async #nextUp(): Promise<{ readonly id: FileId; readonly classId: ClassId } | undefined> {
    const { changes } = this.#needs;
    const ready = (await this.waiting()).filter(
      ({ id, classId }) => changes.isOnServer(classId, `file/${id}`) && this.late.isDue(id),
    );
    const [first] = this.late.inOrder(ready.map(({ id }) => id));
    return ready.find(({ id }) => id === first);
  }

  /** The server has no row for it, and no change that would make one waits. */
  #isHeld = (classId: ClassId, id: FileId): boolean =>
    !Object.keys(this.#needs.changes.read(classId, `file/${id}`).parts).length;

  async #sendOne(classId: ClassId, id: FileId): Promise<void> {
    const { store, door } = this.#needs;
    const kept = await store.file(id);
    if (!kept) return;
    let fault: Error = new NotWhole('The file did not arrive whole.');
    try {
      await door.put(fileName(classId, id), kept.data);
      if (kept.small) await door.put(smallName(classId, id), kept.small);
    } catch (error) {
      // An answer lost last time: the server has it, and takes it no more.
      if (error instanceof Error) fault = error;
    }
    const arrived = await door.arrived(classId, [id]);
    if (!arrived.includes(id)) throw fault;
    await store.dropFile(id);
  }
}

export const openFiles = (needs: Needs): Files => new OpenFiles(needs);
