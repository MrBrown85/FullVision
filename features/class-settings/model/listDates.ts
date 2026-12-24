// The dates in a class list: read as they are written, or in the order the column's own dates prove.

/** Which part of 5/6/2012 comes first. 'ask' when every date could go either way; null when no date needs it. */
export type DateOrder = 'month' | 'day' | 'ask' | null;

const NUMBERS = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** 5/22/2012 and the like: its two first parts can be a month or a day. */
export const isNumbers = (text: string): boolean => NUMBERS.test(text);

/** As 2012-05-15. Null when it can't be read, or is no real day (February 30). */
export function dateIn(text: string, order: DateOrder): string | null {
  const [, y = '', m = '', d = ''] = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text) ?? [];
  if (y) return dayOf(+y, +m, +d);
  const [, a = '', b = '', year = ''] = NUMBERS.exec(text) ?? [];
  if (year) {
    const first = order === 'month' || order === 'day' ? order : proved(+a, +b);
    if (!first) return null;
    return first === 'month' ? dayOf(fullYear(year), +a, +b) : dayOf(fullYear(year), +b, +a);
  }
  // May 15, 2012 and Sept. 5th 2012, then 15 May 2012.
  const monthFirst = /^(?<month>[a-z]+)\.?\s+(?<day>\d{1,2})(?:st|nd|rd|th)?,?\s+(?<year>\d{4})$/i;
  const dayFirst = /^(?<day>\d{1,2})(?:st|nd|rd|th)?\s+(?<month>[a-z]+)\.?,?\s+(?<year>\d{4})$/i;
  const written = (monthFirst.exec(text) ?? dayFirst.exec(text))?.groups;
  const month = MONTHS.indexOf((written?.['month'] ?? '').slice(0, 3).toLowerCase()) + 1;
  return month ? dayOf(Number(written?.['year']), month, Number(written?.['day'])) : null;
}

/** What a column's dates prove together, then what its heading says, as MyEd's "(mm/dd/yyyy)" does. */
export function orderOf(dates: readonly string[], heading: string): DateOrder {
  const parts = dates.flatMap(date => {
    const [, a, b] = NUMBERS.exec(date) ?? [];
    return a && b ? [{ a: +a, b: +b }] : [];
  });
  const [isDay, isMonth] = [parts.some(({ a }) => a > 12), parts.some(({ b }) => b > 12)];
  if (!parts.length) return null;
  if (isMonth !== isDay) return isMonth ? 'month' : 'day';
  const [, first = '', second = ''] =
    /\(\s*(mm|dd)\s*[/.-]\s*(mm|dd)\s*[/.-]\s*yy(?:yy)?\s*\)\s*$/i.exec(heading) ?? [];
  if (first.toLowerCase() === second.toLowerCase()) return 'ask';
  return first.toLowerCase() === 'mm' ? 'month' : 'day';
}

/** The part that comes first, when one over 12 shows which is the day. */
function proved(a: number, b: number): 'month' | 'day' | null {
  if (a > 12) return 'day';
  return b > 12 ? 'month' : null;
}

function dayOf(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? date.toISOString().slice(0, 10) : null;
}

/** 12 is 2012, and 98 is 1998: never a year still to come. */
function fullYear(year: string): number {
  if (year.length === 4) return +year;
  return +year <= new Date().getFullYear() % 100 ? 2000 + +year : 1900 + +year;
}
