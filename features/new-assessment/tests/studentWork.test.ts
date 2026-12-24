import { expect, it } from 'vitest';
import type { WorkOffer } from '../../../data-api/workAsked.ts';
import { FIRST_WORK } from '../../../data-api/workAsked.ts';
import {
  isCloseEarly,
  kindTicks,
  peekButtons,
  withClose,
  withKind,
  withMinutesStep,
  withMinutesTyped,
  withMostStep,
  withMostTyped,
} from '../model/studentWork.ts';

const offer: WorkOffer = { isOffered: true, hasRecording: true, hasEachKind: true, hasOwnGroups: true };
const work = { ...FIRST_WORK, takes: true };

it('never leaves work that takes nothing (L19)', () => {
  const photos = withKind(withKind(work, 'files', offer), 'writing', offer);
  expect(photos.kinds).toEqual(['photos']);
  expect(withKind(photos, 'photos', offer)).toBe(photos);
  expect(withKind(photos, 'link', offer).kinds).toEqual(['photos', 'link']);
});

it('keeps to what an older server can keep', () => {
  const old = { ...offer, hasEachKind: false };
  expect(
    kindTicks(work, old)
      .filter(tick => tick.canChange)
      .map(({ id }) => id),
  ).toEqual(['files', 'recording']);
  const both = withKind(withKind(work, 'recording', old), 'link', old);
  expect(withKind(both, 'recording', old).kinds).toEqual(['photos', 'files', 'writing']);
});

it('takes a length from 1 to 600 minutes, and a group of 2 to 99, or none (L21, L27)', () => {
  expect(withMinutesStep(work, 1).minutes).toBe(8);
  expect(withMinutesStep({ ...work, minutes: 1 }, -1).minutes).toBeNull();
  expect(['12 Min', '900', '0', ''].map(text => withMinutesTyped(work, text).minutes)).toEqual([12, 600, null, null]);
  expect(withMostStep(work, 1).ownMost).toBe(3);
  expect(withMostStep({ ...work, ownMost: 2 }, -1).ownMost).toBeNull();
  expect(['1', 'Up To 5'].map(text => withMostTyped(work, text).ownMost)).toEqual([null, 5]);
});

it('holds the save while the close date is before the due date (L23)', () => {
  const early = { due: '2026-11-10', work: withClose(work, '2026-11-09') };
  expect(isCloseEarly(early)).toBe(true);
  expect(isCloseEarly({ ...early, due: '2026-11-09' })).toBe(false);
  expect(isCloseEarly({ ...early, work: { ...early.work, takesLate: false } })).toBe(false);
  expect(isCloseEarly({ ...early, work: withClose(work, '') })).toBe(false);
});

it('shows the ways in as the student page orders them (L26)', () => {
  expect(peekButtons(work)).toEqual(['photos', 'files', 'writing']);
  expect(peekButtons({ ...work, kinds: ['photos', 'recording', 'link'] })).toEqual([
    'recording',
    'files',
    'photos',
    'link',
  ]);
  expect(peekButtons(FIRST_WORK)).toEqual([]);
});
