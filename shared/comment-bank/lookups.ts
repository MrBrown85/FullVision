/* Small lookups: an item by its id, the middle of some marks, days between dates, and what a sentence was filled from. */
import { parseLocalDate } from '../names-and-dates.ts';

export function _median(xs: number[]) {
  const s = xs.slice().sort(function (a, b) {
    return a - b;
  });
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function _days(a: string, b: string) {
  const x = parseLocalDate(a);
  const y = parseLocalDate(b);
  return (y.getTime() - x.getTime()) / 86400000;
}

export function _has(pv: CbProv, k: string) {
  return Object.prototype.hasOwnProperty.call(pv.values || {}, k);
}

export function _ids(pv: CbProv, slot: string, kind: string) {
  return ((pv.sources || {})[slot] || [])
    .filter(function (k) {
      return k.indexOf(kind + ':') === 0;
    })
    .map(function (k) {
      return k.slice(kind.length + 1);
    });
}

export function _byId<T extends { id?: unknown }>(xs: T[] | undefined, id: unknown) {
  return (xs || []).find(function (x) {
    return String(x.id) === String(id);
  });
}
