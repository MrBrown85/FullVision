// Files on their way up. A file is kept on this device first, then the change that names it is made, and then it goes up on
// its own. This device's copy goes only when the server says it has the file whole.
import type { Changes } from './changes.ts';
import type { ClassId, FileId } from './ids.ts';
import type { KeptFile, Store } from './store.ts';

/** Where the files are kept, and the server that is asked for them. Each throws whenever there is no answer. */
export interface FileDoor {
  /** Refused once the server has the file. */
  put(name: string, data: Blob): Promise<void>;
  /** Which of these the server has whole. */
  arrived(classId: ClassId, files: readonly FileId[]): Promise<readonly FileId[]>;
}

export interface Files {
  /** Rejects when the device has no room for them: then nothing that names them is to be made. */
  keep(files: readonly KeptFile[]): Promise<void>;
  /** Sends the changes that wait, and then every file. Rejects when any didn't get an answer. */
  send(): Promise<void>;
  /** Those still here. `isHeld`: the change that named it was refused, so it can't go up and stays here. */
  waiting(): Promise<readonly { readonly id: FileId; readonly classId: ClassId; readonly isHeld: boolean }[]>;
}

interface Needs {
  readonly changes: Changes;
  readonly store: Store;
  readonly door: FileDoor;
}

const fileName = (classId: ClassId, id: FileId): string => `${classId}/${id}`;
const smallName = (classId: ClassId, id: FileId): string => `${fileName(classId, id)}-small`;

export function openFiles({ changes, store, door }: Needs): Files {
  /** The server has no row for it, and no change that would make one waits. */
  const isHeld = (classId: ClassId, id: FileId): boolean =>
    !Object.keys(changes.read(classId, `file/${id}`).parts).length;

  async function waiting(): ReturnType<Files['waiting']> {
    const all = await store.files();
    for (const classId of new Set(all.map(file => file.classId))) await changes.open(classId);
    return all.map(({ id, classId }) => ({ id, classId, isHeld: isHeld(classId, id) }));
  }

  async function sendOne(classId: ClassId, id: FileId): Promise<void> {
    const kept = await store.file(id);
    if (!kept) return;
    let fault = new Error('The file did not arrive whole.');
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

  return {
    keep: files => store.keepFiles(files),
    waiting,
    async send() {
      await changes.send();
      const faults: Error[] = [];
      for (const { id, classId } of (await waiting()).filter(file => !file.isHeld)) {
        // One that can't go up keeps none of the others back.
        await sendOne(classId, id).catch((error: Error) => faults.push(error));
      }
      if (faults[0]) throw faults[0];
      await changes.send();
    },
  };
}
