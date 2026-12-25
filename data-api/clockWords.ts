const clock = (timeZone?: string) =>
  new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', ...(timeZone && { timeZone }) });
const here = clock();

/** A time as a page writes it: "9:05 p.m.". Chrome writes it so. Safari's engine, which the Mac app runs on, writes "PM". */
export const clockWords = (at: Date, timeZone?: string): string =>
  (timeZone ? clock(timeZone) : here)
    .format(at)
    .replace(/\s*([ap])\.?m\.?$/i, (_, half: string) => ` ${half.toLowerCase()}.m.`);
