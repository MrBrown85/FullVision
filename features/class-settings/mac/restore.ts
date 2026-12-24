// Restore Class from Backup for the Mac: the class opens as soon as it is on this device, and the server's answer is
// asked for after.
import type { ClassId } from '../../../data-api/ids.ts';
import type { BackupRead } from '../../../data-api/restore.ts';
import { readBackup, readNotInBackup, restoreClass } from '../../../data-api/restore.ts';
import { aboutRestore, backupLine, restoredName } from '../model/restore.ts';

interface BackupShown {
  readonly read: BackupRead;
  /** "27 Students · 14 Assessments · Saved Nov 3, 2026" */
  readonly line: string;
}
export async function lookAtBackup(text: string): Promise<BackupShown> {
  const read = await readBackup(text);
  return { read, line: read.problem === null ? backupLine(read) : '' };
}
export const restoreSays = async (): Promise<string> => aboutRestore(await readNotInBackup());

interface ClassRestored {
  /** Null when no class can be made of the file. */
  readonly classId: ClassId | null;
  readonly name: string;
}
let sending: Promise<boolean> = Promise.resolve(true);
export async function restoreBackup(text: string, typed: string): Promise<ClassRestored> {
  const name = restoredName(typed);
  const restored = await restoreClass(text, name);
  if (restored) sending = restored.sent;
  return { classId: restored?.classId ?? null, name };
}
/** False when the server refused the class last restored, which takes it away again. */
export const wasRestoreTaken = (): Promise<boolean> => sending;
