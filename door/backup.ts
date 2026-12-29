// Download Class Backup: everything the class holds, as one file. Restore makes a new class of it (layer/backup.ts). Work
// students sent, bulletins and quizzes are the server's to keep, and the file says so.
import type { BackupFile } from '../data-api/backup.ts';
import { classFile } from '../layer/backup.ts';
import { may } from './access.ts';
import { readClassState } from './classes.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type { BackupFile } from '../data-api/backup.ts';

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
    ...classFile(changes, classId),
  };
  return { name: `gradebook-${classId}-${today(classId)}.json`, text: JSON.stringify(file, null, 2) };
}
