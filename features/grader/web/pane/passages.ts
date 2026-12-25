import type { Passage } from '../../model/pins.ts';

// Each piece of a writing's words is in a span with how far in it starts (`data-at`), counted in whole characters.

const letters = (text: string, upTo: number): number => Array.from(text.slice(0, upTo)).length;
const units = (text: string, count: number): number => Array.from(text).slice(0, count).join('').length;
const startOf = (piece: HTMLElement): number => Number(piece.dataset['at']);
const piecesIn = (sheet: HTMLElement): readonly HTMLElement[] => [...sheet.querySelectorAll<HTMLElement>('[data-at]')];

/** How far into the writing a selection reaches. Null when it is empty, or none of it is in this one. */
export function placesIn(sheet: HTMLElement, range: Range | null): Passage | null {
  if (!range || range.collapsed || !sheet.contains(range.commonAncestorContainer)) return null;
  const places = piecesIn(sheet).flatMap(piece => {
    const words = piece.firstChild;
    if (!(words instanceof Text) || !range.intersectsNode(words)) return [];
    const from = range.startContainer === words ? letters(words.data, range.startOffset) : 0;
    const to = letters(words.data, range.endContainer === words ? range.endOffset : words.length);
    return to > from ? [startOf(piece) + from, startOf(piece) + to] : [];
  });
  return places.length ? { start: Math.min(...places), end: Math.max(...places) } : null;
}

export function selectedIn(sheet: HTMLElement): Range | null {
  const chosen = document.getSelection();
  const range = chosen?.rangeCount ? chosen.getRangeAt(0) : null;
  return placesIn(sheet, range) ? range : null;
}

/** The words on the page. */
export function rangeOn(sheet: HTMLElement, { start, end }: Passage): Range {
  const range = document.createRange();
  for (const piece of piecesIn(sheet)) {
    const words = piece.firstChild;
    if (!(words instanceof Text)) continue;
    const from = startOf(piece);
    const to = from + letters(words.data, words.length);
    if (start >= from && start < to) range.setStart(words, units(words.data, start - from));
    if (end > from && end <= to) range.setEnd(words, units(words.data, end - from));
  }
  return range;
}

/** Where a press is among the words. Null off them. */
export function placeAt(sheet: HTMLElement, x: number, y: number): number | null {
  const at = document.elementFromPoint(x, y);
  // Beside the last word of a line there is a place for the cursor too, and nothing to pin to.
  if (!at || !sheet.contains(at)) return null;
  // Safari had no caretPositionFromPoint until lately.
  const caret = 'caretPositionFromPoint' in document ? document.caretPositionFromPoint(x, y) : caretBefore(x, y);
  const piece = caret?.offsetNode.parentElement?.closest<HTMLElement>('[data-at]');
  if (!caret || !piece || !(caret.offsetNode instanceof Text) || !sheet.contains(piece)) return null;
  return startOf(piece) + letters(caret.offsetNode.data, caret.offset);
}

function caretBefore(x: number, y: number): Pick<CaretPosition, 'offsetNode' | 'offset'> | null {
  const range = document.caretRangeFromPoint(x, y);
  return range && { offsetNode: range.startContainer, offset: range.startOffset };
}
