// Restore Class from Backup's words: what a chosen file holds, before a class is made of it.
import type { BackupRead } from '../../../data-api/restore.ts';
import { LABELS } from './labels.ts';

const day = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A day the server or this device wrote. "Nov 3, 2026", or '' for none. */
export function daySaid(when: string): string {
  const at = Date.parse(when);
  return Number.isNaN(at) ? '' : day.format(at).replaceAll('.', '');
}

/** "27 Students · 14 Assessments · Saved Nov 3, 2026" */
export function backupLine({ students, assessments, saved }: BackupRead): string {
  const when = daySaid(saved);
  return [count(students, 'Student'), count(assessments, 'Assessment'), when && `Saved ${when}`]
    .filter(Boolean)
    .join(' · ');
}

/** What the window says over the file box, with what a backup never holds. */
export function aboutRestore(notIn: readonly string[]): string {
  return [LABELS.aboutRestore, ...notIn, LABELS.othersNotChanged].join(' ');
}

export const restoredName = (typed: string): string => typed.trim() || LABELS.restoredClass;
