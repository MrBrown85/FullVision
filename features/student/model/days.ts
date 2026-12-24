// Days as the page says them. A day is "2026-10-16" and has no zone, so neither does reading it.
const DAY_LENGTH = 86_400_000;

const form = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: 'UTC' });
  return (day: string): string => {
    const at = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
    return Number.isNaN(at) ? '' : format.format(at);
  };
};

/** "Oct 16". '' for no day. */
export const shortDay = form({ month: 'short', day: 'numeric' });
/** "Oct 16, 2026". */
export const longDay = form({ month: 'short', day: 'numeric', year: 'numeric' });
/** "October 2026". */
export const monthOf = form({ month: 'long', year: 'numeric' });
/** "October". */
export const monthName = form({ month: 'long' });
/** "Oct". */
export const shortMonth = form({ month: 'short' });

/** A day as a number, one more each day, to measure between them. */
export const numberOfDay = (day: string): number =>
  Math.floor(Date.parse(`${day.slice(0, 10)}T00:00:00Z`) / DAY_LENGTH);
export const dayNumbered = (number: number): string => new Date(number * DAY_LENGTH).toISOString().slice(0, 10);
