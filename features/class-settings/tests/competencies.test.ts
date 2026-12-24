import { expect, it } from 'vitest';
import type { ClassCompetency, ClassMap } from '../../../data-api/classMap.ts';
import { toCompetencyId, toFolderId } from '../../../data-api/ids.ts';
import { cleanCode, countFolder, folderCounts, listParts, namesSaid, stepPlace } from '../model/competencies.ts';

const about = { words: '', source: '', isEdited: false, iCan: [], subject: null, colour: '', bankId: '', heading: '' };
const one = (id: string, folder: string | null = null): ClassCompetency => ({
  ...about,
  id: toCompetencyId(id),
  code: id,
  name: id,
  folder: folder === null ? null : toFolderId(folder),
});
const [writing, reading] = ['writing', 'reading'].map(id => ({
  id: toFolderId(id),
  name: id,
  colour: '',
  isOne: true,
}));
if (!writing || !reading) throw new Error('two folders');
const map: ClassMap = {
  competencies: [one('a'), one('b', 'writing'), one('c'), one('d', 'writing')],
  folders: [writing, reading],
  subjects: [],
  areFoldersOne: true,
  courses: [],
};

it('puts competencies in no folder where their order has them, among the folders (Y4)', () => {
  const parts = listParts(map).map(({ folder, competencies }) => [folder?.name, ...competencies.map(({ id }) => id)]);
  expect(parts).toEqual([[undefined, 'a'], ['writing', 'b', 'd'], [undefined, 'c'], ['reading']]);
});

it('adds up the parts of the overall, and says what a folder’s choice changes (Y10, Y11, Y13, Y14)', () => {
  expect(folderCounts(map).says).toBe('The overall has 3 parts, including 2 competencies in no folder.');
  expect(countFolder(map, writing, false)).toEqual([{ kind: 'folders', areOne: false, only: null }]);
  expect(countFolder({ ...map, areFoldersOne: false }, writing, true)).toEqual([
    { kind: 'folders', areOne: true, only: 'writing' },
  ]);
});

it('moves one past the next in its folder, and stops at the ends', () => {
  expect(stepPlace(map, toCompetencyId('b'), 1)).toEqual({ kind: 'place', ids: ['d'], folder: 'writing', before: 'b' });
  expect(stepPlace(map, toCompetencyId('b'), -1)).toBeNull();
});

it('keeps a code to six, and names three before it counts (Z1, AA6)', () => {
  expect(cleanCode(' eng 10a-xy ')).toBe('ENG10A');
  expect(namesSaid(['A', 'B', 'C'])).toBe('A, B and C');
  expect(namesSaid(['A', 'B', 'C', 'D'])).toBe('4 competencies');
});
