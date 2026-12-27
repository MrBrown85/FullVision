// The order of things by the server's clock. One this device has not sent yet has no time from it: it is the latest.

type When = string | null | undefined;
const isBefore = (one: When, other: When): boolean => Boolean(one) && (!other || String(one) < other);

export function oldestFirst(one: When, other: When): number {
  if (isBefore(one, other)) return -1;
  return isBefore(other, one) ? 1 : 0;
}
export const newestFirst = (one: When, other: When): number => oldestFirst(other, one);
