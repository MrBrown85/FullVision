// Days as whole numbers, counted from 1970-01-01 in UTC, so a date never moves with the device's own zone. The calendar
// and its No School days count in them.

const DAY = 86_400_000;

/** Null for anything that isn't a whole date. */
export function dayOf(iso: string): number | null {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) ?? [];
  return year && month && day ? Date.UTC(Number(year), Number(month) - 1, Number(day)) / DAY : null;
}

export const isoOf = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);

/** 0 is Sunday. */
export const weekday = (day: number): number => new Date(day * DAY).getUTCDay();

const longDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "Fri, Dec 4" */
export const dayWords = (day: number): string => longDay.format(day * DAY);

const shortDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "Dec 4" */
export const shortDayWords = (day: number): string => shortDay.format(day * DAY);
