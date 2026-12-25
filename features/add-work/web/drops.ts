// What is dragged over the page: files and folders from the computer, or a file already on it.
import type { DragEvent as ReactDragEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { isHidden, isRead } from '../model/taken.ts';

/** A file from the computer, by its folders and name. */
export interface Dropped {
  readonly file: File;
  readonly path: string;
}

/** A file of this page's own is marked as one, so a file from the computer is never taken for it, nor the other way. */
const PLACED = 'application/x-fullvision-placed';
const WAITING = 'application/x-fullvision-waiting';
/** A page of the scan, which only Split the Scan takes. */
export const SCAN_PAGE = 'application/x-fullvision-scan-page';

/** The row the file held now came from: a browser tells what is dragged only once it is dropped. */
let from: Element | null = null;

export const drag = (event: ReactDragEvent, fileId: string, isPlaced: boolean): void => {
  from = event.currentTarget.closest('[data-student]');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData(isPlaced ? PLACED : WAITING, fileId);
};

/** Where a drop would go now: a student, or null for the page. */
interface Over {
  readonly studentId: StudentId | null;
  readonly isMove: boolean;
}

function overAt(event: DragEvent): Over | null {
  const types = event.dataTransfer?.types ?? [];
  const row = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-student]') : null;
  const studentId = row?.dataset['student'] ? toStudentId(row.dataset['student']) : null;
  if (types.includes('Files')) return { studentId, isMove: false };
  const isMove = types.includes(PLACED);
  if (isMove && row === from) return null;
  return studentId && (isMove || types.includes(WAITING)) ? { studentId, isMove } : null;
}

export const foundFrom = (files: readonly File[]): readonly Dropped[] =>
  files.map(file => ({ file, path: file.webkitRelativePath || file.name }));

interface Takes {
  /** Whether there are students to put files on, and nothing is being added. */
  readonly mayTake: boolean;
  readonly onFiles: (files: readonly Dropped[], studentId: StudentId | null) => void;
  readonly onFile: (fileId: string, studentId: StudentId) => void;
  /** A folder's files are being found, or have been. */
  readonly onLooking: (isLooking: boolean) => void;
}

/** Listens to the whole window, so no file dropped anywhere opens in place of the page. */
export function useDrops({ mayTake, onFiles, onFile, onLooking }: Takes): Over | null {
  const [over, setOver] = useState<Over | null>(null);
  const look = useEffectEvent((event: DragEvent) => (mayTake ? overAt(event) : null));
  // The page may have changed while a folder was looked through.
  const found = useEffectEvent((files: readonly Dropped[]) => onFiles(files, null));
  const drop = useEffectEvent((event: DragEvent) => {
    const at = look(event);
    const data = event.dataTransfer;
    setOver(null);
    if (!at || !data) return;
    const own = data.types.includes('Files') ? '' : data.getData(PLACED) || data.getData(WAITING);
    if (own && at.studentId) return onFile(own, at.studentId);
    const files = droppedIn(data);
    if (!(files instanceof Promise)) return onFiles(files, at.studentId);
    // A folder is never one student's, wherever it lands.
    onLooking(true);
    files
      .then(found)
      .catch(reportError)
      .finally(() => onLooking(false));
  });
  useEffect(() => {
    const move = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes(SCAN_PAGE)) return;
      event.preventDefault();
      const now = look(event);
      if (event.dataTransfer && !now) event.dataTransfer.dropEffect = 'none';
      setOver(was => (was && now && was.studentId === now.studentId && was.isMove === now.isMove ? was : now));
    };
    const land = (event: DragEvent) => {
      event.preventDefault();
      drop(event);
    };
    const leave = (event: DragEvent) => event.relatedTarget === null && setOver(null);
    window.addEventListener('dragover', move);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', land);
    return () => {
      window.removeEventListener('dragover', move);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', land);
    };
  }, []);
  return over;
}

/** What a drop holds. A folder's files take a moment to find, and a browser gives up a folder only during the drop itself,
 * so this is asked then. */
export function droppedIn(data: DataTransfer): readonly Dropped[] | Promise<readonly Dropped[]> {
  const entries = [...data.items].flatMap(item => item.webkitGetAsEntry() ?? []);
  return entries.some(entry => entry.isDirectory) ? filesIn(entries) : foundFrom([...data.files]);
}

/** One more than are read at a time, so the page knows there were more. */
const ENOUGH = 301;
const isFolder = (entry: FileSystemEntry): entry is FileSystemDirectoryEntry => entry.isDirectory;
const isFile = (entry: FileSystemEntry): entry is FileSystemFileEntry => entry.isFile;

/** Every file in the folders and the folders inside them. */
async function filesIn(entries: readonly FileSystemEntry[]): Promise<readonly Dropped[]> {
  const found: Dropped[] = [];
  let read = 0;
  const look = async (entry: FileSystemEntry): Promise<void> => {
    if (read >= ENOUGH || isHidden(entry.name)) return;
    if (isFolder(entry)) {
      const reader = entry.createReader();
      // A batch at a time, then an empty one.
      for (let batch = await batchOf(reader); batch.length; batch = await batchOf(reader))
        for (const inside of batch) await look(inside);
    } else if (isFile(entry)) {
      const file = await new Promise<File | null>(done => entry.file(done, () => done(null)));
      if (!file) return;
      found.push({ file, path: file.name });
      if (isRead({ path: file.name, type: file.type })) read += 1;
    }
  };
  for (const entry of entries) await look(entry);
  return found;
}

const batchOf = (reader: FileSystemDirectoryReader) =>
  new Promise<readonly FileSystemEntry[]>(done => reader.readEntries(done, () => done([])));
