import { expect, it } from 'vitest';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import type { BoxDoor } from '../model/box.ts';
import { noteShown, offersAt, offerTook, starterTook } from '../model/box.ts';
import { openDraft } from '../model/draft.ts';
import { madeStarter, respect, student, TAGS } from './made.ts';

const good = madeStarter('Good work', { type: 'strength', context: 'discussion', tags: [respect] });
const door: BoxDoor = {
  readStudents: () => [student],
  readTags: () => [{ name: 'Tags', tags: TAGS }],
  readStarters: () => [good],
  readAssessments: () => [],
  readMap: () => [],
  addTag: () => null,
  addStarter: () => null,
  addObservation: () => 'added',
};
const about = {
  classId: toClassId('sci8'),
  studentIds: [student.id],
  workId: toAssessmentId('gone'),
  canChange: false,
};
const draft = (text: string) => ({ ...openDraft(about, null), text });

it('says whom it is about, and what it offers', () => {
  const shown = noteShown(draft(''), door);
  expect(shown.about).toBe('Zoë St. Pierre');
  expect(shown.types.map(({ name }) => name)).toEqual(['Strength', 'Growth', 'Concern', 'Note']);
});

it('offers what the shorthand could be, and takes the one picked by its id', () => {
  expect(offersAt(draft('Good'), 4, door)).toBeNull();
  expect(offersAt(draft('So #respe'), 9, door)).toMatchObject({
    lines: [{ id: respect.id, name: 'Respect' }],
    isReady: true,
  });
  expect(offersAt(draft('#zebra'), 6, door)).toMatchObject({ lines: [{ name: '+ New Tag “zebra”' }], isReady: false });
  expect(offersAt(draft('/'), 1, door)?.lines[0]).toMatchObject({ type: 'strength', sets: 'Discussion · Respect' });
  const took = offerTook(draft('So #respe'), 9, respect.id, door);
  expect(took).toMatchObject({ draft: { text: 'So ', note: { tagIds: [respect.id] } }, caret: 3 });
  expect(starterTook(draft('Then '), good.id, 5, 5, door)).toMatchObject({
    draft: { text: 'Then Good work' },
    caret: 14,
  });
});
