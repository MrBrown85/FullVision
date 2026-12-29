// The teacher's comments pinned to a student's writing, each kept by itself. The student has them once they are returned.
import type { Cell } from '../data-api/marks.ts';
import type { OpenedPins, Pin } from '../data-api/pins.ts';
import { number, text } from '../layer/reads.ts';
import { may } from './access.ts';
import type { HandInId } from './ids.ts';
import { toPinId } from './ids.ts';
import { keepAt, putsAt } from './pinned.ts';
import { writingIn } from './writing.ts';

export type { OpenedPins, Pin } from '../data-api/pins.ts';

export const LONGEST_PIN = 1000;

/** Null when the hand-in is gone. */
export function openPins(cell: Cell, id: HandInId, _length: number): Promise<OpenedPins | null> {
  const { classId } = cell;
  if (!writingIn(cell, id)) return Promise.resolve(null);
  // A hand-in can hold a recording too, and the comments at its moments are not the writing's (moments.ts).
  const now = (): readonly Pin[] =>
    putsAt(classId, { handin: id })
      .filter(put => 'start' in put)
      .map(pin => ({
        id: toPinId(pin.id),
        start: number(pin['start']),
        end: number(pin['end']),
        text: text(pin['text']),
      }));
  return Promise.resolve({
    now,
    change: change => {
      const pins = now();
      if (writingIn(cell, id) && may(classId, 'edit')) {
        const next = change(pins).map(pin => ({ ...pin, text: pin.text.trim() }));
        keepAt(
          classId,
          { handin: id },
          next,
          pins.map(pin => pin.id),
        );
      }
      return Promise.resolve();
    },
  });
}
