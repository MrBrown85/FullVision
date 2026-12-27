const clock = (timeZone?: string) =>
  new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', ...(timeZone && { timeZone }) });
const here = clock();

/** A time as a page writes it: "9:05 p.m.". Chrome writes it so. Safari's engine, which the Mac app runs on, writes "PM". */
export const clockWords = (at: Date, timeZone?: string): string =>
  (timeZone ? clock(timeZone) : here)
    .format(at)
    .replace(/\s*([ap])\.?m\.?$/i, (_, half: string) => ` ${half.toLowerCase()}.m.`);

export function clockIn(timeZone: string) {
  return {
    day: new Intl.DateTimeFormat('sv-SE', { timeZone }), // which writes a day as 2026-10-16
    /** "9:05 p.m." */
    time: (at: Date) => clockWords(at, timeZone),
    /** "9:05 PM" */
    plainTime: new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }),
  };
}

export type ClassClock = ReturnType<typeof clockIn>;
