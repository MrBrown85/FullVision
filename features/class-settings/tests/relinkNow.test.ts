// The Mac's review of a file of competencies: what was picked, replayed on the class as it is.
import { expect, it, vi } from 'vitest';
import { toClassId, toCompetencyId } from '../../../data-api/ids.ts';
import type { ReviewAsked } from '../model/relinkNow.ts';
import { nothingIn, readReview, saveReview } from '../model/relinkNow.ts';

const { save } = vi.hoisted(() => ({ save: vi.fn(() => true) }));
const mine = {
  id: toCompetencyId('m1'),
  code: 'LAB',
  name: 'Lab Safety',
  words: 'Works safely',
  source: '',
  isEdited: false,
  iCan: [],
  folder: null,
  subject: null,
  colour: '',
  bankId: '',
  heading: '',
};
vi.mock('../../../data-api/classMap.ts', () => ({
  readClassMap: () => ({ competencies: [mine], folders: [], subjects: [], areFoldersOne: true, courses: [] }),
  readRemoved: () => [],
  readScoredOn: () => 3,
  readMapColours: () => ['blue'],
}));
vi.mock('../../../data-api/mapChanges.ts', () => ({
  saveMap: save,
  newCompetencyId: () => toCompetencyId('new'),
  newFolderId: () => 'f',
}));

const asked: ReviewAsked = {
  classId: toClassId('sci'),
  courses: null,
  fileName: 'list.csv',
  text: 'Code,Title,Curricular Competency\nASK,Asking,Asks questions\n',
  picks: [],
};

it('applies only what is picked, and says the scores that stay', () => {
  const start = readReview(asked);
  expect(start?.groups.map(({ kind, lines }) => [kind, lines.length])).toEqual([
    ['tick', 1],
    ['keep', 1],
  ]);
  const [add, only] = [start?.groups[0]?.lines[0], start?.groups[1]?.lines[0]];
  expect(only).toMatchObject({ isOn: false, scores: 'Has scores in 3 assessments. Scores stay either way.' });
  const picks = [
    { key: add?.key ?? '', isOn: false },
    { key: only?.key ?? '', isOn: true },
  ];
  expect(readReview({ ...asked, picks })?.groups[1]?.lines[0]?.isOn).toBe(true);
  expect(saveReview({ ...asked, picks })).toBe(true);
  expect(save).toHaveBeenLastCalledWith('sci', [{ kind: 'remove', ids: ['m1'] }]);
});

it('says when a file holds none', () => {
  expect(readReview({ ...asked, text: '' })).toBeNull();
  expect(nothingIn('list.csv').words[0]).toMatch(/^No competencies were found in list\.csv\./);
});
