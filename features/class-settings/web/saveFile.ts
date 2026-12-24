import type { BackupFile } from '../../../data-api/backup.ts';

const LINK_KEPT = 60_000;

/** Hands the browser a file to save. */
export function saveFile({ name, text }: BackupFile, type: 'application/json' | 'text/csv'): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), LINK_KEPT);
}
