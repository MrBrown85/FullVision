// Values from the data layer, checked as they arrive. Its own types are loose, so the door reads each one as unknown. One in
// the wrong shape reads as a blank, and is told (malformed.ts).
import { lookedIn, tellMalformed } from './malformed.ts';

export type Fields = Readonly<Record<string, unknown>>;

/** Nothing came, which is no fault. */
const isAbsent = (value: unknown): boolean => value === null || value === undefined || value === '';

export function fieldsOf(value: unknown): Fields {
  if (isFields(value)) {
    lookedIn(value);
    return value;
  }
  if (!isAbsent(value)) tellMalformed(value, 'a set of fields');
  return {};
}

function isFields(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function listOf(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) {
    lookedIn(value);
    return value;
  }
  if (!isAbsent(value)) tellMalformed(value, 'a list');
  return [];
}

/** What a questionnaire's answer holds goes by the kind of question: words, a list, or a set of fields. The two below read
 * the one shape, and another kind's is no fault. */
export const fieldsIfAny = (value: unknown): Fields => fieldsOf(isFields(value) ? value : null);
export const listIfAny = (value: unknown): readonly unknown[] => listOf(Array.isArray(value) ? value : null);

/** A row read as unknown, given back to the data layer it came from, which has its own types for it. Changes nothing. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as said above
export const handBack = <T>(row: unknown): T => row as T;

export function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (!isAbsent(value)) tellMalformed(value, 'words');
  return '';
}

export function numberOf(value: unknown): number | null {
  if (isAbsent(value)) return null;
  const number = Number(value);
  const isFinite = Number.isFinite(number);
  if (typeof value !== 'number' && (typeof value !== 'string' || !isFinite)) tellMalformed(value, 'a number');
  return isFinite ? number : null;
}

/** The one of `choices` this is, or null. */
export function oneOf<T extends string>(value: unknown, choices: readonly T[]): T | null {
  return choices.find(choice => choice === value) ?? null;
}
