// How a field's value is read as its kind, whatever is stored in it.
import type { Json } from './change.ts';

export type Put = Json | undefined;

export const text = (put: Put): string => (typeof put === 'string' ? put : '');
export const words = (put: Put): string | null => (typeof put === 'string' ? put : null);
export const number = (put: Put): number => (typeof put === 'number' ? put : 0);
export const amount = (put: Put): number | null => (typeof put === 'number' ? put : null);
export const isOn = (put: Put): boolean => put === true;
export const isOnUnlessOff = (put: Put): boolean => put !== false;
export const choice = (put: Put): boolean | null => (typeof put === 'boolean' ? put : null);
export const list = (put: Put): readonly string[] => (Array.isArray(put) ? put.map((each: Put) => text(each)) : []);
export const isFields = (put: Put): put is { readonly [key: string]: Json } =>
  typeof put === 'object' && put !== null && !Array.isArray(put);
export const whole = (put: Put): { readonly [key: string]: Json } | null => (isFields(put) ? put : null);
/** One of these, else the first. */
export const oneOf =
  <const T extends string>(first: T, ...others: readonly T[]) =>
  (put: Put): T =>
    others.find(each => each === put) ?? first;
/** One of these, or null. */
export const orNull =
  <const T extends string>(...all: readonly T[]) =>
  (put: Put): T | null =>
    all.find(each => each === put) ?? null;
/** The id of a thing, kept as the id it is. */
export const idOf =
  <T extends string>() =>
  (put: Put): T | null =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- an id is made on a device and only ever handed back
    typeof put === 'string' ? (put as T) : null;

/** A list of ids of one kind. */
export const idsOf =
  <T extends string>() =>
  (put: Put): readonly T[] =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as in idOf
    list(put) as readonly T[];
