import { expect, it } from 'vitest';
import type { ClassCompetencies } from '../../../data-api/competencies.ts';
import { toCompetencyId, toFolderId, toLinkedTagId } from '../../../data-api/ids.ts';
import type { Choosable } from '../../../data-api/choosable.ts';
import { chosenWords, foldersShown } from '../model/choosing.ts';

const plan = toCompetencyId('plan');
const ask = toCompetencyId('ask');
const listen = toCompetencyId('listen');
const ALL: readonly Choosable[] = [
  {
    id: plan,
    storedAs: toLinkedTagId('PL'),
    code: 'PL',
    name: 'Plan',
    wording: 'Choose how to investigate.',
    colour: '',
  },
  { id: ask, storedAs: toLinkedTagId('QU'), code: 'QU', name: 'Ask', wording: 'Ask questions.', colour: '' },
  { id: listen, storedAs: toLinkedTagId('LI'), code: 'LI', name: 'Listen', wording: 'Hear others out.', colour: '' },
];
const IN_FOLDERS: ClassCompetencies = {
  folders: [
    {
      id: toFolderId('inquiry'),
      name: 'Inquiry',
      competencies: [
        { id: plan, name: 'Plan' },
        { id: ask, name: 'Ask' },
      ],
    },
  ],
  loose: [{ id: listen, name: 'Listen' }],
};
const shown = (search: string, classOf = IN_FOLDERS) =>
  foldersShown(classOf, ALL, search).map(folder => [folder.name, folder.competencies.map(({ id }) => id)]);

it('lists them in their folders, those in none last (K32)', () => {
  expect(shown('')).toEqual([
    ['Inquiry', [plan, ask]],
    ['Other Competencies', [listen]],
  ]);
  expect(shown('', { folders: [], loose: IN_FOLDERS.loose })).toEqual([['Competencies', [listen]]]);
});

it.each([
  ['qu', ask],
  ['listen', listen],
  [' INVESTIGATE ', plan],
])('finds "%s" in the code, the name or the wording (K32)', (search, id) => {
  expect(shown(search).map(([, ids]) => ids)).toEqual([[id]]);
});

it('finds nothing that isn’t there', () => {
  expect(shown('algebra')).toEqual([]);
});

it('says how many are chosen (K32)', () => {
  expect([0, 1, 3].map(chosenWords)).toEqual(['None chosen', '1 chosen', '3 chosen']);
});
