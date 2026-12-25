// The Mac's presses on Competencies: which ask first, and what each saves.
import { beforeEach, expect, it, vi } from 'vitest';
import type { ClassMap } from '../../../data-api/classMap.ts';
import { toClassId, toCompetencyId, toFolderId } from '../../../data-api/ids.ts';
import type { MapAct } from '../model/mapNow.ts';
import { askMapAct, readMapNow, saveMapAct } from '../model/mapNow.ts';

const { map, moves, save } = vi.hoisted(() => ({ map: vi.fn(), moves: vi.fn(), save: vi.fn(() => true) }));
vi.mock('../../../data-api/classMap.ts', () => ({ readClassMap: map, readMapColours: () => ['blue', 'green'] }));
vi.mock('../../../data-api/classes.ts', () => ({ readClassState: () => 'here' }));
vi.mock('../../../data-api/curriculum.ts', () => ({ readCourse: () => null, readBankPlace: () => null }));
vi.mock('../../../data-api/mapChanges.ts', () => ({
  movesOfMap: moves,
  saveMap: save,
  newFolderId: () => toFolderId('new'),
}));

const about = { words: 'Asks', source: '', isEdited: false, iCan: ['I can ask'], subject: null, colour: '' };
const [one, two] = ['one', 'two'].map(toCompetencyId);
if (!one || !two) throw new Error('two competencies');
const folder = { id: toFolderId('writing'), name: 'Writing', colour: '', isOne: true };
const shown: ClassMap = {
  competencies: [one, two].map(id => ({
    ...about,
    id,
    code: id,
    name: id,
    bankId: '',
    heading: '',
    folder: id === two ? folder.id : null,
  })),
  folders: [folder],
  subjects: [],
  areFoldersOne: true,
  courses: [],
};
const classId = toClassId('sci');
const act = (of: Partial<MapAct> & Pick<MapAct, 'kind'>): MapAct => ({
  ids: [],
  folder: null,
  before: null,
  subject: null,
  text: '',
  lines: [],
  isOne: false,
  ...of,
});

beforeEach(() => {
  save.mockClear();
  map.mockReturnValue(shown);
  moves.mockReturnValue([{ studentId: 'kit', name: 'Kit', from: '3.0', to: '3.2' }]);
});

it('asks before a change that moves a grade, and saves the rest at once', () => {
  expect(askMapAct(classId, act({ kind: 'place', ids: [one], folder: folder.id }))?.words[0]).toBe(
    '1 student’s grade would change.',
  );
  expect(askMapAct(classId, act({ kind: 'name', ids: [one], text: 'Asking' }))).toBeNull();
  moves.mockReturnValue([]);
  expect(askMapAct(classId, act({ kind: 'place', ids: [one], folder: folder.id }))).toBeNull();
  // Remove, and a folder that holds any, ask even when no grade moves.
  expect(askMapAct(classId, act({ kind: 'remove', ids: [one] }))?.title).toBe('Remove Competency');
  expect(askMapAct(classId, act({ kind: 'drop folder', folder: folder.id }))?.title).toBe('Delete Folder');
});

it('saves what was typed, and nothing for a blank name', () => {
  expect(saveMapAct(classId, act({ kind: 'name', ids: [one], text: ' Asking ' }))).toBe(true);
  expect(save).toHaveBeenLastCalledWith(classId, [{ kind: 'edit', id: one, to: { name: 'Asking' } }]);
  expect(saveMapAct(classId, act({ kind: 'name', ids: [one], text: '  ' }))).toBe(false);
  expect(saveMapAct(classId, act({ kind: 'add folder', ids: [one], folder: toFolderId('f2') }))).toBe(true);
  expect(save).toHaveBeenLastCalledWith(classId, [expect.objectContaining({ id: 'f2', ids: [one], name: 'Group 2' })]);
});

it('gives the list in its folders with what each says', () => {
  const { parts, isAllIn } = readMapNow(classId);
  expect(parts.map(({ folder: its, count }) => [its?.name, count])).toEqual([
    [undefined, '1 Competency'],
    ['Writing', '1 Competency'],
  ]);
  expect(isAllIn).toBe(false);
  expect(parts[0]?.rows[0]?.about).toBe('1 I Can');
});
