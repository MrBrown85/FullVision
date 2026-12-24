// The teacher's comments pinned to a student's writing: read and saved a hand-in at a time, its whole list each time. The
// student has them once they are returned (shared/data-writing-comments.ts).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { HandInId, PinId } from './ids.ts';
import { toPinId } from './ids.ts';
import './layer.ts';
import { getWritingComments, saveWritingComments } from '../shared/data-writing-comments.ts';
import '../shared/writing-rule.ts'; // it checks them
import '../shared/writing-marks-rule.ts'; // and with this the words they are on are outlined (shared/writing-marks.css)
import type { Cell } from './marks.ts';
import { writingFor } from './writing.ts';

/** `start` and `end` are places in the writing's words, so it stays on them at any width or zoom. */
export interface Pin {
  readonly id: PinId;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

export const LONGEST_PIN = 1000;

type Pins = readonly Pin[];
type Change = (pins: Pins) => Pins;

const pinsOf = (all: unknown): Pins =>
  listOf(all).map(one => {
    const { id, start, end, text } = fieldsOf(one);
    return { id: toPinId(id), start: numberOf(start) ?? 0, end: numberOf(end) ?? 0, text: textOf(text) };
  });

/** One writing's comments. */
export interface OpenedPins {
  /** With every change made here, sent or not. */
  readonly now: () => Pins;
  /** Shown at once, and saved in turn. Answers once `now` has what the server said. */
  readonly change: (change: Change) => Promise<void>;
}

/** Null when they can't be read, or the hand-in is gone. `length`: how many characters its words are. */
export async function openPins(cell: Cell, id: HandInId, length: number): Promise<OpenedPins | null> {
  const { classId } = cell;
  const one = writingFor(cell, id);
  const read: unknown = one && (await getWritingComments(classId, one));
  const row = read ? fieldsOf(read) : null;
  if (!one || !row || !Array.isArray(row['comments'])) return null;
  let [kept, rev, last] = [pinsOf(row['comments']), numberOf(row['rev']) ?? 0, Promise.resolve()];
  const waiting: Change[] = [];
  const send = async (change: Change) => {
    const next = change(kept);
    try {
      if (!may(classId, 'edit')) return;
      const answer: unknown = await saveWritingComments(classId, one, [...next], rev, crypto.randomUUID(), length);
      const { result, rev: now, comments } = fieldsOf(answer);
      rev = numberOf(now) ?? rev;
      // Another device saved first: its list, with the words written here.
      if (Array.isArray(comments)) kept = pinsOf(comments);
      else if (result === 'saved' || result === 'failed') kept = next;
    } finally {
      waiting.splice(waiting.indexOf(change), 1);
      noteChoice(); // To Return counts these too
    }
  };
  return {
    now: () => waiting.reduce((pins, change) => change(pins), kept),
    change: change => {
      waiting.push(change);
      const sent = last.then(() => send(change));
      last = sent.catch(() => undefined);
      return sent;
    },
  };
}
