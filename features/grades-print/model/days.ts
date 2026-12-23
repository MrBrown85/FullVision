// Days as the printed sheets say them. A day is YYYY-MM-DD.

const dateOf = (day: string): Date => {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
};

/** "Sep 9". */
export const shortDay = (day: string): string =>
  day && dateOf(day).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });

/** "Sep 9, 2026". */
export const longDay = (day: string): string =>
  day && dateOf(day).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });

/** "Sep 2 – Nov 14, 2026": the year once, when both are in it. */
export function dayRange(from: string, to: string): string {
  if (!from || !to) return longDay(from || to);
  return `${from.slice(0, 4) === to.slice(0, 4) ? shortDay(from) : longDay(from)} – ${longDay(to)}`;
}

export interface SchoolDay {
  /** "Mon Oct 19". */
  readonly name: string;
  readonly day: string;
  readonly monday: string;
}

const two = (n: number) => String(n).padStart(2, '0');
const dayOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** Monday to Friday, from this week's Monday, or the next one at a weekend. It doesn't know the holidays. */
export function schoolDays(count: number, now: number): readonly SchoolDay[] {
  const today = new Date(now);
  const weekday = today.getDay();
  const toMonday = weekday === 6 ? 2 : 1 - weekday;
  const from = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + toMonday + days);
  return Array.from({ length: count }, (_, i) => {
    const week = Math.floor(i / 5) * 7;
    const date = from(week + (i % 5));
    const weekdayName = date.toLocaleDateString('en-CA', { weekday: 'short' });
    return { name: `${weekdayName} ${shortDay(dayOf(date))}`, day: dayOf(date), monday: dayOf(from(week)) };
  });
}
