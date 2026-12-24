// Comments pinned to a student's writing: the words each is on, their order and numbers, and where their cards go beside the
// sheet. A place is a count of characters into the writing's words, an emoji as one.
import type { PinId } from '../../../data-api/ids.ts';
import type { Pin } from '../../../data-api/pins.ts';
import type { WritingRun } from '../../../data-api/writing.ts';

/** The words a comment is on. */
export interface Passage {
  readonly start: number;
  readonly end: number;
}

/** What is being written: a new comment, or with an `id` one that is there. */
export interface PinDraft extends Passage {
  readonly id: PinId | null;
  readonly text: string;
}

const isSpace = (letter: string | undefined): boolean => /\s/.test(letter ?? '');

/** Less the spaces and line ends at either side. Null for no words. */
export function passageOf(words: string, from: number, to: number): Passage | null {
  const letters = Array.from(words);
  let [start, end] = [from, Math.min(to, letters.length)];
  while (start < end && isSpace(letters[start])) start += 1;
  while (end > start && isSpace(letters[end - 1])) end -= 1;
  return end > start ? { start, end } : null;
}

/** The sentence at a place: to a full stop, a question mark or an exclamation mark, or the end of its line or cell. */
export function sentenceAt(words: string, at: number): Passage | null {
  const letters = Array.from(words);
  const isLineEnd = (i: number) => letters[i] === '\n' || letters[i] === '\t';
  const isBetween = (i: number) => /[.!?]/.test(letters[i - 1] ?? '') && isSpace(letters[i]);
  let [start, end] = [at, at];
  while (start > 0 && !isLineEnd(start - 1) && !isBetween(start)) start -= 1;
  while (end < letters.length && !isLineEnd(end) && !isBetween(end)) end += 1;
  return passageOf(words, start, end);
}

/** A comment as it shows: with its number, by where its words are. */
export interface ShownPin extends Pin {
  readonly number: number;
}

export const inOrder = (pins: readonly Pin[]): readonly ShownPin[] =>
  [...pins]
    .sort((a, b) => a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : 1))
    .map((pin, i) => ({ ...pin, number: i + 1 }));

/** Some of a run's words, all of them in the same comments. */
export interface RunPiece {
  readonly text: string;
  readonly start: number;
  readonly pins: readonly PinId[];
  /** A comment starts, or ends, with it. */
  readonly isStart: boolean;
  readonly isEnd: boolean;
  /** The numbers of the comments whose last words these are. */
  readonly numbers: readonly ShownPin[];
}

/** A run, cut where comments start and end. */
export function piecesOf({ text, start }: WritingRun, pins: readonly ShownPin[]): readonly RunPiece[] {
  const letters = Array.from(text);
  const end = start + letters.length;
  const inside = pins.flatMap(pin => [pin.start, pin.end]).filter(at => at > start && at < end);
  const cuts = [...new Set([start, ...inside])].sort((a, b) => a - b);
  return cuts.map((from, i) => {
    const to = cuts[i + 1] ?? end;
    const here = pins.filter(pin => pin.start < to && pin.end > from);
    return {
      text: letters.slice(from - start, to - start).join(''),
      start: from,
      pins: here.map(({ id }) => id),
      isStart: here.some(pin => pin.start === from),
      isEnd: here.some(pin => pin.end === to),
      numbers: here.filter(pin => pin.end === to),
    };
  });
}

/** What is written, kept: null for a new one with no words. One that was there and is emptied goes. */
export function draftKept(draft: PinDraft, newId: PinId): ((pins: readonly Pin[]) => readonly Pin[]) | null {
  const text = draft.text.trim();
  const { id, start, end } = draft;
  if (!text) return id && pinGone(id);
  const pin = { id: id ?? newId, start, end, text };
  return pins => [...pins.filter(each => each.id !== pin.id), pin];
}

export const pinGone =
  (id: PinId) =>
  (pins: readonly Pin[]): readonly Pin[] =>
    pins.filter(pin => pin.id !== id);

/** A card's room beside the sheet, and between two of them. */
export const CARD_COLUMN = 264;
const APART = 8;

/** How far down the sheet a card's words are, and how tall the card is. */
interface CardAt {
  readonly words: number;
  readonly height: number;
}

/** Each card level with its words, and lower only so that none covers the one over it. */
export function cardTops(cards: readonly CardAt[]): readonly number[] {
  let next = 0;
  return cards.map(({ words, height }) => {
    const top = Math.max(next, words);
    next = top + height + APART;
    return top;
  });
}
