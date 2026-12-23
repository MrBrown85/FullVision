// The columns of a printed sheet: a piece of work each, by category, or a school day each, by week.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { PrintedClass } from '../../../data-api/printGrades.ts';
import type { PrintChoices, ShownWork } from './choices.ts';
import { byDate, workChosen } from './choices.ts';
import { schoolDays, shortDay } from './days.ts';

export interface PrintColumn {
  /** Null for a school day. */
  readonly work: AssessmentId | null;
  /** YYYY-MM-DD, '' for work with no date. */
  readonly day: string;
  /** Its category or its week, in a band over its columns. */
  readonly group: { readonly id: string; readonly name: string };
  /** What it is headed, on one line or two. They read up the column. */
  readonly title: readonly string[];
  /** Under the title: the day, and what it is out of. */
  readonly under: readonly string[];
  readonly average: string;
}

/** The title in two lines at most. A number stays with the word before it, "Quiz 10", and what doesn't fit ends in "…". */
export function titleLines(title: string, letters: number): readonly string[] {
  const words: string[] = [];
  for (const word of title.split(/\s+/).filter(Boolean)) {
    const together = `${words.at(-1)} ${word}`;
    if (words.length && /^\d+[a-z]?$/i.test(word) && together.length <= letters) words.splice(-1, 1, together);
    else words.push(word.length > letters ? `${word.slice(0, letters - 1)}…` : word);
  }
  const lines: string[] = [];
  for (const word of words) {
    const longer = `${lines.at(-1)} ${word}`;
    if (lines.length && longer.length <= letters) lines.splice(-1, 1, longer);
    else lines.push(word);
  }
  const [first, second, more] = lines;
  if (first === undefined || second === undefined || more === undefined) return lines;
  return [first, `${second.replace(/…$/, '').slice(0, letters - 1)}…`];
}

/** By category, in the class's order, then by date, then by name. Work with no category is last. */
export function workColumns(given: PrintedClass, choices: PrintChoices, shown: ShownWork, letters: number) {
  const placeOf = new Map(given.categories.map(({ id }, i) => [id, i]));
  const columns = workChosen(given, choices, shown).map(work => {
    const place = (work.categoryId && placeOf.get(work.categoryId)) ?? given.categories.length;
    return { work, place, category: given.categories[place] };
  });
  columns.sort((a, b) => a.place - b.place || byDate(a.work, b.work) || a.work.title.localeCompare(b.work.title));
  return columns.map(({ work, category }): PrintColumn => ({
    work: work.id,
    day: work.assigned,
    group: category ? { id: category.id, name: category.name || 'Category' } : { id: '', name: 'No Category' },
    title: titleLines(work.title, letters),
    under: [shortDay(work.assigned), work.total],
    average: work.average,
  }));
}

/** A week cut short by the edge of the page is too narrow for its name. */
const NAMED_WEEK = 3;

export function dayColumns(count: number, now: number): readonly PrintColumn[] {
  const days = schoolDays(count, now);
  return days.map(({ name, day, monday }) => {
    const isNamed = days.filter(other => other.monday === monday).length >= NAMED_WEEK;
    const week = { id: monday, name: isNamed ? `Week of ${shortDay(monday)}` : '' };
    return { work: null, day, group: week, title: [name], under: [], average: '' };
  });
}
