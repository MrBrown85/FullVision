// Sums as they come out on paper. A + or − is a third, which a computer can't hold exactly, so an average that is exactly
// 2.5 can come out 2.4999999999999996.

/** To 12 significant figures. Anything compared with a boundary, or rounded to be read, goes through this first. The value
    itself is never changed. */
export const onPaper = (value: number): number => (Number.isFinite(value) ? Number(value.toPrecision(12)) : value);

/** A half rounds up. */
export const wholeNumber = (value: number): number => Math.round(onPaper(value));
export const oneDecimal = (value: number): number => wholeNumber(value * 10) / 10;

export const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** Null with none. */
export const mean = (values: readonly number[]): number | null => (values.length ? sum(values) / values.length : null);

/** The middle one, or the mean of the two middle ones. Null with none. */
export function median(values: readonly number[]): number | null {
  const sorted = [...values].sort((one, other) => one - other);
  const half = sorted.length / 2;
  return mean(sorted.slice(Math.ceil(half) - 1, Math.floor(half) + 1));
}

/** 1 for more, -1 for less. */
export const direction = (change: number): -1 | 0 | 1 => (change > 0 ? 1 : change < 0 ? -1 : 0);

export const clamp = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
