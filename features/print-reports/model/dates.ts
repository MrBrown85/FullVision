// Days as a report prints them. A day is YYYY-MM-DD, read at noon so that no time zone moves it.
const said = (day: string, options: Intl.DateTimeFormatOptions): string =>
  day && new Date(`${day}T12:00:00`).toLocaleDateString('en-CA', options);

/** "Oct 15". */
export const monthDay = (day: string): string => said(day, { month: 'short', day: 'numeric' });

/** "Oct 15, 2026". */
export const fullDay = (day: string): string => said(day, { month: 'short', day: 'numeric', year: 'numeric' });

/** "October", with no year. */
export const monthOf = (day: string): string => said(day, { month: 'long' });

/** "Sep 2 – Nov 14, 2026". '' unless both are known. */
export function termDays(starts: string, ends: string): string {
  if (!starts || !ends) return '';
  const first = starts.slice(0, 4) === ends.slice(0, 4) ? monthDay(starts) : fullDay(starts);
  return `${first} – ${fullDay(ends)}`;
}

/** "Friday, December 4". */
export const weekdayOf = (day: string): string => said(day, { weekday: 'long', month: 'long', day: 'numeric' });
