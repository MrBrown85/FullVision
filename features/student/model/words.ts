// How the page says a count, a day and an observation's type. A day is "2026-10-16" and has no zone, so neither does
// reading it.
import type { ObservationType } from '../../../data-api/observations.ts';

/** "1 score", "3 scores", and "1 competency", "3 competencies" with `many`. */
export const counted = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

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

export const NOTE_TYPES = [
  { id: 'strength', name: 'Strength' },
  { id: 'growth', name: 'Growth' },
  { id: 'concern', name: 'Concern' },
  { id: 'note', name: 'Note' },
] as const satisfies readonly { readonly id: ObservationType; readonly name: string }[];

/** '' for an observation with no type. */
export const typeName = (type: ObservationType | null): string => NOTE_TYPES.find(({ id }) => id === type)?.name ?? '';
