// How a class's reports come out on paper: how many sheets each student's is, whose is longest, and what is said of it.
import type { StudentId } from '../../../data-api/ids.ts';
import type { StudentReport } from './report.ts';
import type { FilledSide } from './sides.ts';

export interface Fit {
  readonly studentId: StudentId;
  readonly sheets: number;
  /** A part or a card is taller than a side, so some of it can't print. */
  readonly isTooLong: boolean;
  readonly hasNoComment: boolean;
  readonly hasNoAttendance: boolean;
  /** Everything on it, one under the other, in pixels: whose report is longest. */
  readonly tall: number;
}

export const fitOf = (report: StudentReport, sides: readonly FilledSide[], tall: number): Fit => ({
  studentId: report.studentId,
  sheets: Math.max(1, Math.ceil(sides.length / 2)),
  isTooLong: sides.some(({ pieces, right }) => [...pieces, ...right].some(({ isTooLong }) => isTooLong)),
  hasNoComment: report.hasNoComment,
  hasNoAttendance: report.hasNoAttendance,
  tall,
});

const sheetsOf = (count: number): string => `${count} ${count === 1 ? 'sheet' : 'sheets'}`;

export interface Badge {
  readonly words: string;
  readonly look: 'over' | 'none' | 'ok';
  /** Why, under the pointer, where the words don't say it. */
  readonly why: string;
}

export function badgeOf({ sheets, isTooLong, hasNoComment }: Fit): Badge {
  if (isTooLong) return { words: 'Too long', look: 'over', why: 'A block is taller than a page.' };
  if (sheets > 1) return { words: sheetsOf(sheets), look: 'over', why: '' };
  if (hasNoComment) return { words: 'No comment', look: 'none', why: 'No Teacher Comment. The box prints with lines.' };
  return { words: sheetsOf(1), look: 'ok', why: '' };
}

/** Those on the most sheets first, then as they were given. */
export const bySheets = <T extends { readonly id: StudentId }>(
  students: readonly T[],
  fits: ReadonlyMap<StudentId, Fit>,
): readonly T[] => {
  const sheets = ({ id }: T) => fits.get(id)?.sheets ?? 1;
  return [...students].sort((a, b) => sheets(b) - sheets(a));
};

/** Whose report is longest, once the whole class is laid out: a report that runs over is seen first. */
export const longest = (fits: readonly Fit[]): StudentId | null =>
  fits.reduce<Fit | null>((most, fit) => (most && most.tall >= fit.tall ? most : fit), null)?.studentId ?? null;

export interface FitLine {
  /** "1 sheet for Ava · 27 sheets for the class, double-sided" */
  readonly words: string;
  /** "Too long for a page: Ava, Ben, Cy and 2 more", '' for nobody. */
  readonly tooLong: string;
}

/** `shown`: the student on screen, null in Everyone. Null until the whole class is laid out. */
export function fitLine(
  fits: readonly Fit[],
  count: number,
  shown: { readonly id: StudentId; readonly shortName: string } | null,
  nameOf: (id: StudentId) => string,
): FitLine | null {
  if (!count || fits.length < count) return null;
  const own = shown && fits.find(({ studentId }) => studentId === shown.id);
  const all = fits.reduce((sum, { sheets }) => sum + sheets, 0);
  const over = fits.filter(({ isTooLong }) => isTooLong).map(({ studentId }) => nameOf(studentId));
  const more = over.length > 3 ? ` and ${over.length - 3} more` : '';
  return {
    words: [
      ...(own ? [`${sheetsOf(own.sheets)} for ${shown.shortName}`] : []),
      `${sheetsOf(all)} for the class, double-sided`,
    ].join(' · '),
    tooLong: over.length ? `Too long for a page: ${over.slice(0, 3).join(', ')}${more}` : '',
  };
}

const KINDS = { report: '', after: 'After the Report', feedback: 'Feedback', blank: 'Blank' };

/** Over each side: "Front", or "Sheet 2 · Back · Feedback" when there are several sheets. */
export function sideName(sides: readonly FilledSide[], at: number): string {
  const kind = KINDS[sides[at]?.kind ?? 'report'];
  const sheet = sides.length > 2 ? `Sheet ${Math.floor(at / 2) + 1}` : '';
  return [sheet, at % 2 ? 'Back' : 'Front', kind].filter(Boolean).join(' · ');
}

/** "27 students · 1 sheet each", or "27 students · 24 on 1 sheet, 3 on 2". */
export function sheetsLine(sheets: readonly number[]): string {
  const counts = [...new Set(sheets)].sort((a, b) => a - b);
  const [only = 1] = counts;
  const each = sheets.length === 1 ? '' : ' each';
  const how =
    counts.length > 1
      ? counts
          .map(count => `${sheets.filter(n => n === count).length} on ${count}${count === 1 ? ' sheet' : ''}`)
          .join(', ')
      : `${sheetsOf(only)}${each}`;
  return `${sheets.length} ${sheets.length === 1 ? 'student' : 'students'} · ${how}`;
}
