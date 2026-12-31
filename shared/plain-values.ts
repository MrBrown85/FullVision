// @ts-check
/* Small helpers more than one page file needs: reading a value of unknown type, and putting one into words. */

/** Whether `map` has `key` as its own. */
export function hasKey(map: object, key: unknown): key is string {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key);
}

/** The list itself, or an empty one for anything else. */
export function listOf<T>(v: T[] | null | undefined): T[];
export function listOf(v: unknown): unknown[];
export function listOf(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Any value as text; '' for null and undefined. */
export function textOf(v: unknown): string {
  return v == null ? '' : String(v);
}

/** Text as it is, or '' for anything that is not text. */
export function onlyText(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

/** A time as the server writes it, in milliseconds, or null. The server writes to the microsecond; a browser is only
    sure to read three decimal places, so the rest are dropped first. */
export function timeOf(v: unknown): number | null {
  const t = v ? Date.parse(String(v).replace(/(\.\d{3})\d+/, '$1')) : NaN;
  return isFinite(t) ? t : null;
}

/** One value as text with its keys in order, so two copies compare equal whatever order their keys came in. */
export function sortedJson(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(sortedJson).join(',') + ']';
  if (v && typeof v === 'object') {
    const map = v as Record<string, unknown>;
    const pairs = Object.keys(map)
      .sort()
      .map(k => JSON.stringify(k) + ':' + sortedJson(map[k]));
    return '{' + pairs.join(',') + '}';
  }
  return JSON.stringify(v === undefined ? null : v);
}

/** Place `i` in a list of `n`, kept inside it. */
export function clampIndex(i: unknown, n: number): number {
  const x = Math.floor(Number(i) || 0);
  return n > 0 ? Math.max(0, Math.min(n - 1, x)) : 0;
}

/** A level number, 1 to 4, for a class name; 0 for anything else. */
export function levelClass(level: unknown): number {
  const lv = Math.round(Number(level));
  return lv >= 1 && lv <= 4 ? lv : 0;
}

/** An id made safe inside a quoted attribute selector. */
export function cssSafe(id: unknown): string {
  return String(id).replace(/["\\]/g, '');
}

/** "1 piece", "2 pieces". */
export function countOf(n: number, one: string, many: string): string {
  return n + ' ' + (n === 1 ? one : many);
}

export function pagesInWords(n: number | undefined): string {
  return n === 1 ? '1 page' : n + ' pages';
}

/** A date as the student page shows it: a day (YYYY-MM-DD) at noon, so no time zone moves it. */
export function dateInWords(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return '';
  const t = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
  return isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-CA', opts || { month: 'long', day: 'numeric' });
}
