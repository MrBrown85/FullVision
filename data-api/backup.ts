// Download Class Backup: everything the class holds, as one file. Restore makes a new class of it (layer/backup.ts). Work
// students sent or wrote in Reflect, bulletins and quizzes are the server's to keep, and the file says so.
import { classFile } from '../layer/backup.ts';
import { may } from './access.ts';
import { readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** A file for the page to save. */
export interface BackupFile {
  readonly name: string;
  readonly text: string;
}

/** The file and the window say the same. */
export const REFLECT_NOT_IN_BACKUP = 'What students wrote in Reflect is not in a backup.';

/** Null when the class isn't all here: a file without its students would look like a backup and be none. */
export async function classBackup(classId: ClassId): Promise<BackupFile | null> {
  const { FVBackupRestore: words } = await import('../shared/backup-restore.ts');
  const { changes, things, today } = layer();
  const own = things.read(classId, 'class', classId);
  const state = readClassState(classId);
  if (!own || !may(classId, 'manage') || (state !== 'here' && state !== 'offline')) return null;
  const file = {
    savedAt: new Date().toISOString(),
    name: own.name,
    photos: own.studentPage && own.sendWork ? words.PHOTOS_NOTE : undefined,
    bulletins: words.BULLETINS_NOTE,
    quizzes: words.QUIZZES_NOTE,
    reflect: REFLECT_NOT_IN_BACKUP,
    ...classFile(changes, classId),
  };
  return { name: `gradebook-${classId}-${today(classId)}.json`, text: JSON.stringify(file, null, 2) };
}
