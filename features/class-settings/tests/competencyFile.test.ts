import { expect, it } from 'vitest';
import { competenciesIn } from '../model/competencyFile.ts';

it('reads the columns by their headings, or in the export’s order without them (AA8)', () => {
  const [one] = competenciesIn('Folder,Title,I Can Statements\nLabs,Safety,"I can plan\nI can act"\n,,\n');
  expect(one).toMatchObject({ name: 'Safety', folder: 'Labs', iCan: ['I can plan', 'I can act'], words: '' });
  expect(competenciesIn('LS1,Safety,Work safely,,Labs')[0]).toMatchObject({ code: 'LS1', words: 'Work safely' });
  expect(competenciesIn('Colour\nblue')).toEqual([]);
});
