// The year's attendance, as the teacher copies it: what a typed total may be, and what is said of it.
import type { Attendance } from '../../../data-api/commentSaved.ts';
import type { Report } from '../../../data-api/reportComments.ts';
import { LABELS } from './labels.ts';

const MOST = 200;

/** A whole number from 0 to 200, null for an empty box, and undefined for anything else: it is never rounded or saved. */
export function totalTyped(text: string): number | null | undefined {
  const typed = text.trim();
  if (!typed) return null;
  return /^\d+$/.test(typed) && Number(typed) <= MOST ? Number(typed) : undefined;
}

export interface AttendanceNote {
  readonly words: string;
  /** The totals lower than an earlier report's. They are saved: the teacher may be putting one right. */
  readonly low: readonly ('absences' | 'lates')[];
}

/** `isSaid`: the comment has a sentence about it. */
export function attendanceNote(
  { absences, lates, before }: Attendance,
  reports: readonly Report[],
  isSaid: boolean,
): AttendanceNote {
  const isLower = (now: number | null, was: number | null) => now !== null && was !== null && now < was;
  const low = (['absences', 'lates'] as const).filter(key =>
    key === 'absences' ? isLower(absences, before.absences) : isLower(lates, before.lates),
  );
  const [first] = low;
  if (!first) {
    const isEntered = absences !== null || lates !== null;
    return { words: isSaid ? LABELS.attendanceAdded : isEntered ? '' : LABELS.attendanceOptional, low };
  }
  const isAbsent = first === 'absences';
  const count = (isAbsent ? before.absences : before.lates) ?? 0;
  const number = isAbsent ? before.absencesIn : before.latesIn;
  const report = reports.find(each => each.number === number)?.name ?? `Report ${number}`;
  const total = `${count} ${isAbsent ? 'absence' : 'late'}${count === 1 ? '' : 's'}`;
  return { words: `Lower than the ${total} entered for the ${report} report. Enter the total to date.`, low };
}
