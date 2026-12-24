import { expect, it } from 'vitest';
import { toClassId, toCompetencyId } from '../../../data-api/ids.ts';
import type { Review } from '../model/relink.ts';
import { changesOf, homeOf } from '../model/relink.ts';

const words = { words: '', source: '', iCan: [], bankId: '' };
const mine = {
  ...words,
  id: toCompetencyId('m'),
  code: 'DA1',
  name: 'Moving',
  isEdited: false,
  folder: null,
  subject: null,
  colour: '',
  heading: '',
};
const incoming = (name: string, folder: string) => ({
  ...words,
  name,
  code: '',
  folder,
  makesFolder: false,
  course: null,
});
const over = { competencies: [mine], folders: [], subjects: [], areFoldersOne: true, courses: [] };
const none = { add: [], changed: [], replaced: [], filled: [], onlyMine: [], same: [] };
const review: Review = { ...none, classId: toClassId('c'), courses: null, fileName: 'a.csv', over };

it('moves a merged competency beside most of its parts, and renames nothing (AA17)', () => {
  const parts = [incoming('A', 'Creating'), incoming('B', 'Reflecting'), incoming('C', 'Reflecting')];
  const one = { mine, incoming: parts, takesTheirs: true };
  expect(homeOf(one)).toBe('Reflecting');
  const changes = changesOf({ ...review, replaced: [one] });
  expect(changes.map(({ kind }) => kind)).toEqual(['add', 'add', 'add', 'into']);
});

it('changes nothing the teacher kept (AA15, AA16)', () => {
  const kept = { ...review, changed: [{ mine, incoming: incoming('A', ''), takesTheirs: false }] };
  expect(changesOf({ ...kept, onlyMine: [{ mine, isRemoved: false }] })).toEqual([]);
});
