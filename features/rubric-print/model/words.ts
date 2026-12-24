import { headerOf } from '../../../data-api/printGrades.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Printable } from '../../../data-api/printable.ts';
import type { DraftsLeftOut, PrintedStudent } from '../../../data-api/rubricPrints.ts';
import type { Sheet } from '../../../data-api/rubricSheets.ts';
import { LABELS } from './labels.ts';

/** How the sheets came out on the paper: how far the text shrank, and how many still don't fit. */
export interface Fit {
  readonly scale: number;
  readonly cutOff: number;
}

/** The line at the foot. */
export function footWords(count: number, isBlank: boolean, kind: Printable['kind'], { scale, cutOff }: Fit): string {
  if (!count) return isBlank ? LABELS.nothing : LABELS.nobody;
  if (cutOff)
    return `${cutOff === 1 ? '1 sheet does not fit' : `${cutOff} sheets do not fit`} and will be cut off. Try a larger layout or leave something out.`;
  const what = isBlank ? 'blank rubric' : kind === 'rubric' ? 'rubric' : 'score sheet';
  const text = scale < 1 ? ` · Text at ${Math.round(scale * 100)}% to fit` : '';
  return `${count} ${what}${count === 1 ? '' : 's'}${text}`;
}

/** "Print 3 Pages" */
export const printButton = (pages: number): string =>
  pages ? `Print ${pages} ${pages === 1 ? 'Page' : 'Pages'}` : 'Print';

/** Under the students: how many were printed and when, and who has changed since. '' for none. */
export function printedWords(students: readonly PrintedStudent[]): string {
  const printed = students.filter(({ stands }) => stands === 'printed' || stands === 'changed');
  const days = new Set(printed.map(({ day }) => day));
  const count = printed.length;
  if (!count) return '';
  const latest = [...printed].sort((one, other) => one.printedAt.localeCompare(other.printedAt)).at(-1)?.day ?? '';
  const changed = students.filter(({ stands }) => stands === 'changed').map(({ name }) => name);
  const first = `${count === 1 ? '1 rubric' : `${count} rubrics`} printed${days.size === 1 ? '' : ', most recently'} ${latest}.`;
  if (!changed.length) return first;
  const who = changed.length <= 4 ? `: ${changed.join(', ')}` : '';
  return `${first} ${changed.length === 1 ? '1 has' : `${changed.length} have`} changed since then${who}.`;
}

/** Beside a name in Pick Students. */
export function standWords({ isScored, stands, day }: PrintedStudent, isAnyPrinted: boolean): string {
  if (!isScored) return LABELS.notScored;
  if (stands === 'printed') return `printed ${day}`;
  if (stands === 'changed') return `changed since ${day}`;
  return isAnyPrinted ? LABELS.notPrinted : '';
}

export const draftsTitle = ({ count }: DraftsLeftOut): string =>
  count === 1 ? '1 Grade Isn’t Returned Yet' : `${count} Grades Aren’t Returned Yet`;

export const markedWords = (count: number): string =>
  `Marked ${count === 1 ? '1 rubric' : `${count} rubrics`} as printed.`;

/** The parts of "Rubric – Avery Chen – Lab Report – Science 8 Block A". */
export function fileParts(
  classId: ClassId,
  { title, kind }: Printable,
  sheets: readonly Sheet[],
  isBlank: boolean,
): readonly string[] {
  const { className: name, block } = headerOf(classId);
  const [only, ...others] = sheets;
  const noun = kind === 'points' ? 'Score Sheet' : 'Rubric';
  const isOne = isBlank || !others.length;
  return [
    isOne ? noun : `${noun}s`,
    isBlank || others.length ? '' : (only?.student ?? ''),
    title,
    name.toLowerCase().includes(block.toLowerCase()) ? name : `${name} ${block}`,
  ];
}
