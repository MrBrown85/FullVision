// The Print box: whose reports it prints, what it says before they do, and what the file is called.
import type { StudentId } from '../../../data-api/ids.ts';
import type { ToHear, Warning } from './beforePrinting.ts';
import { said } from './beforePrinting.ts';
import type { Fit } from './fit.ts';
import { count } from './panel.ts';

export type Who = 'one' | 'all' | 'changed';

/** One student who could print. */
export interface ToPrint {
  readonly id: StudentId;
  readonly name: string;
}

export interface PrintWho {
  /** The student on screen when the box was opened from One Student. */
  readonly shown: ToPrint | null;
  /** Everyone picked. */
  readonly picked: readonly ToPrint[];
  /** Those whose pages are not as they were in the last copy they were printed in. */
  readonly changed: readonly StudentId[];
  /** "Printed Oct 20, 3:40 p.m.", '' when this report has never printed. */
  readonly last: string;
}

export interface WhoChoice {
  readonly id: Who;
  readonly name: string;
}

export const whoChoices = ({ shown, picked, changed, last }: PrintWho): readonly WhoChoice[] => [
  ...(shown ? [{ id: 'one' as const, name: `This Student · ${shown.name}` }] : []),
  { id: 'all', name: `All Students · ${picked.length}` },
  ...(last && changed.length
    ? [
        {
          id: 'changed' as const,
          name: `Changed Since the Last Print · ${changed.length} · ${last.replace(/^Printed /, '')}`,
        },
      ]
    : []),
];

/** Whose reports the choice prints, in the class's order. A choice no longer offered is everyone picked. */
export function printed(from: PrintWho, who: Who): readonly ToPrint[] {
  if (who === 'one' && from.shown) return [from.shown];
  if (who === 'changed' && from.last && from.changed.length)
    return from.picked.filter(({ id }) => from.changed.includes(id));
  return from.picked;
}

/** Whose pages differ from the last copy they were in, or were in none. Marks are what markOfPages gives. */
export const changedSince = (
  now: ReadonlyMap<StudentId, string>,
  before: Readonly<Record<StudentId, string | undefined>>,
): readonly StudentId[] => [...now].filter(([id, mark]) => before[id] !== mark).map(([id]) => id);

/** What to know before printing. */
export function warnings(
  students: readonly ToPrint[],
  fits: ReadonlyMap<StudentId, Fit>,
  hear: ToHear,
): readonly Warning[] {
  const those = (isOne: (fit: Fit) => boolean) =>
    students.filter(({ id }) => {
      const fit = fits.get(id);
      return fit !== undefined && isOne(fit);
    });
  const names = (list: readonly ToPrint[]) => list.map(({ name }) => name).join(', ');
  const have = (list: readonly ToPrint[]) => `${names(list)} ${list.length === 1 ? 'has' : 'have'}`;
  const noComment = those(fit => fit.hasNoComment);
  const noAttendance = those(fit => fit.hasNoAttendance);
  const tooLong = those(fit => fit.isTooLong);
  const [writeFor, enterFor] = [noComment[0], noAttendance[0]];
  const nobodys = noAttendance.length === students.length;
  return [
    ...(writeFor
      ? [
          {
            words: `${have(noComment)} no Teacher Comment. The box prints with lines.`,
            fix: { name: 'Write Them Now', first: writeFor.id },
          },
        ]
      : []),
    ...(enterFor
      ? [
          {
            words: `${nobodys ? 'No attendance is entered for this report.' : `${have(noAttendance)} no attendance entered.`} Their reports print without it.`,
            fix: { name: 'Enter It Now', first: enterFor.id },
          },
        ]
      : []),
    ...(tooLong.length ? [{ words: `${names(tooLong)}: a block is taller than a page.`, fix: null }] : []),
    ...said(students, hear),
  ];
}

/** "Print 54 Pages", "Print 1 Page on Legal". */
export const printWords = (pages: number, isLegal: boolean): string =>
  pages ? `Print ${count(pages, 'Page', 'Pages')}${isLegal ? ' on Legal' : ''}` : 'Print';

/** What Save as PDF calls the file: "Progress Report – Ava One – Science 8 Block A – Term 1". */
export const fileName = (students: readonly ToPrint[], className: string, reportName: string): string =>
  [
    students.length === 1 ? 'Progress Report' : 'Progress Reports',
    students.length === 1 ? students[0]?.name : '',
    className,
    reportName,
  ]
    .filter(Boolean)
    .join(' – ');

/** "4 Grades Aren’t Returned Yet" */
export const draftsTitle = (n: number): string =>
  n === 1 ? '1 Grade Isn’t Returned Yet' : `${n} Grades Aren’t Returned Yet`;
