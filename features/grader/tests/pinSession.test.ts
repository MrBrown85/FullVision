import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toHandInId, toPinId, toStudentId } from '../../../data-api/ids.ts';
import type { Pin } from '../../../data-api/pins.ts';
import {
  pinBegun,
  pinDropped,
  pinEdited,
  pinKept,
  pinRemoved,
  pinsOpened,
  pinsShown,
  pinTyped,
  sentencePicked,
  wordsPicked,
} from '../model/pinSession.ts';

const cell = { classId: toClassId('class'), assessmentId: toAssessmentId('work'), studentId: toStudentId('ana') };

function doorOf() {
  let pins: readonly Pin[] = [];
  const change = (does: (all: readonly Pin[]) => readonly Pin[]) => {
    pins = does(pins);
    return Promise.resolve();
  };
  return {
    now: () => pins,
    hasBank: () => true,
    wholeBank: () => [{ text: 'Say how.', count: '' }],
    openPins: () => Promise.resolve({ now: () => pins, change }),
    openWriting: () => Promise.resolve({ blocks: [], words: 'It rained. We ran home.' }),
  };
}

it('keeps a comment on the words picked, half written until it is done (G2, G6, G6a, G10)', async () => {
  const [id, door] = [toHandInId('writing'), doorOf()];
  expect(await pinsOpened(cell, id, door)).toBe(true);
  expect(sentencePicked(id, 13)).toEqual({ start: 11, end: 23 });
  expect(wordsPicked(id, 2, 9)).toEqual({ start: 3, end: 9 });
  pinBegun(id, 11, 23, toPinId('one'));
  pinTyped(id, 'Say why.');
  // Another student, and back.
  expect(pinsShown(cell, id, door)).toMatchObject({ typed: 'Say why.', cards: [{ number: 1, isLit: true }] });
  expect(door.now()).toEqual([]);
  pinKept(id, toPinId('one'));
  expect(door.now()).toEqual([{ id: 'one', start: 11, end: 23, text: 'Say why.' }]);
  expect(pinsShown(cell, id, door)).toMatchObject({ writing: null, cards: [{ isLit: true, canBank: true }] });
});

it('drops, changes and deletes one (G6, G11)', async () => {
  const [id, door] = [toHandInId('other'), doorOf()];
  await pinsOpened(cell, id, door);
  pinBegun(id, 0, 10, toPinId('one'));
  pinDropped(id);
  pinKept(id, toPinId('one'));
  expect(door.now()).toEqual([]);
  pinBegun(id, 0, 10, toPinId('one'));
  pinTyped(id, 'Say how.');
  pinKept(id, toPinId('one'));
  // In the bank already.
  expect(pinsShown(cell, id, door).cards[0]?.canBank).toBe(false);
  pinEdited(id, toPinId('one'));
  pinTyped(id, 'Say when.');
  pinKept(id, toPinId('unused'));
  expect(door.now()).toMatchObject([{ id: 'one', text: 'Say when.' }]);
  pinRemoved(id, toPinId('one'));
  expect(door.now()).toEqual([]);
});
