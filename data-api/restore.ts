// Restore Class from Backup: a file Download Class Backup saved becomes a new class. No other class changes.
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';

const rules = async () => (await import('../shared/backup-restore.ts')).FVBackupRestore;

/** What a chosen file holds. */
export interface BackupRead {
  /** Why it is no backup, or null. The rest is empty then. */
  readonly problem: string | null;
  readonly name: string;
  readonly students: number;
  readonly assessments: number;
  /** When it was saved. '' when the file doesn't say. */
  readonly saved: string;
  /** False in a file from before November 2026: the class starts as Proficiency. */
  readonly hasSettings: boolean;
}

const NONE: BackupRead = { problem: null, name: '', students: 0, assessments: 0, saved: '', hasSettings: false };

export async function readBackup(text: string): Promise<BackupRead> {
  const { parseBackup } = await rules();
  try {
    const file = fieldsOf(parseBackup(text));
    return {
      problem: null,
      name: textOf(fieldsOf(file['courseInfo'])['name']),
      students: listOf(file['students']).length,
      assessments: listOf(file['assessments']).length,
      saved: textOf(file['savedAt']),
      hasSettings: Boolean(file['courseInfo']),
    };
  } catch (failure) {
    return { ...NONE, problem: failure instanceof Error ? failure.message : String(failure) };
  }
}

/** What a backup never holds, as the window says it. */
export async function readNotInBackup(): Promise<readonly string[]> {
  const { BULLETINS_NOT_IN_BACKUP, QUIZZES_NOT_IN_BACKUP, PHOTOS_NOT_IN_BACKUP, anyClassTakesWork } = await rules();
  return [BULLETINS_NOT_IN_BACKUP, QUIZZES_NOT_IN_BACKUP, ...(anyClassTakesWork() ? [PHOTOS_NOT_IN_BACKUP] : [])];
}

export interface Restored {
  readonly classId: ClassId;
  /** Whether the server took it. False takes the class away again. Offline it waits, and the class is here meanwhile. */
  readonly sent: Promise<boolean>;
}

/** Null when the file reads as a backup but no class can be made of it. */
export async function restoreClass(text: string, name: string): Promise<Restored | null> {
  const { parseBackup, restoreClassFromBackup } = await rules();
  try {
    const { cid, sent } = fieldsOf(restoreClassFromBackup(parseBackup(text), { name }));
    return {
      classId: toClassId(cid),
      sent: Promise.resolve(sent).then(
        () => true,
        () => false,
      ),
    };
  } catch (failure) {
    reportError(failure);
    return null;
  }
}
