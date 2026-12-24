import type { KeyboardEvent } from 'react';

const ROWS = '[data-row]';

/** Moves the keyboard to the next or the last row of the open card, or to the score box in it. */
export function stepRow(from: HTMLElement, by: -1 | 1): boolean {
  const card = from.closest('[data-grading]');
  const row = from.closest<HTMLElement>(ROWS);
  const rows = [...(card?.querySelectorAll<HTMLElement>(ROWS) ?? [])];
  const open = rows.filter(each => each === row || each.dataset['row'] !== 'locked');
  const next = row && open[open.indexOf(row) + by];
  if (!next) return false;
  const box = next.querySelector<HTMLInputElement>('input[data-score]');
  (box ?? next).focus();
  box?.select();
  return true;
}

/** A key pressed on a row itself, not in a box or on a button's own keys, and with nothing held. */
export const isRowKey = (event: KeyboardEvent<HTMLElement>): boolean =>
  !event.metaKey &&
  !event.ctrlKey &&
  !event.altKey &&
  !event.nativeEvent.isComposing &&
  !(event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') &&
  !(event.target instanceof HTMLTextAreaElement);
