// @ts-check
/* send-when.ts: the days and times Check and Hand In and Handed In write (s/send.ts). */

const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
export function fmtDay(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) {
  if (!iso) return '';
  const t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
  return isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-CA', opts || DAY);
}
// A clock time, "11:40" (no a.m. or p.m.: the Not Handed In screen's "Finish by" line).
export function clockTime(ms: number) {
  const t = new Date(ms);
  const h = t.getHours() % 12 || 12;
  return h + ':' + String(t.getMinutes()).padStart(2, '0');
}
// "Friday, Dec 4 · 12:11 p.m." (the Handed In board's; "a.m." and "p.m." as the cards write them).
export function sentWhen(ms: number) {
  const t = new Date(ms);
  const day = t.toLocaleDateString('en-CA', { weekday: 'long' }) + ', ' + fmtDay(t.toISOString(), DAY);
  return day + ' · ' + clockTime(ms) + ' ' + (t.getHours() < 12 ? 'a.m.' : 'p.m.');
}
