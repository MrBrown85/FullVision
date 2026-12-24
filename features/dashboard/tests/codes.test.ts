import { expect, it } from 'vitest';
import type { ClassColumn } from '../../../data-api/classColumns.ts';
import { toFolderId } from '../../../data-api/ids.ts';
import { codesOf } from '../model/codes.ts';

const column = (name: string, codes: readonly string[], isFolder = false): ClassColumn => ({
  key: name,
  folderId: isFolder ? toFolderId(name) : null,
  competencyIds: [],
  codes,
  name,
  title: name,
  note: '',
});

it('gives each column letters no other has (Y5)', () => {
  const folder = column('Questioning and Predicting', ['QP1', 'QP2'], true);
  expect(codesOf([folder, column('Continuity & Change', [''])])).toEqual(['QP', 'CC']);
  expect(codesOf([column('Significance', ['CE1']), column('Perspectives on Work', ['CE2'])])).toEqual(['SIG', 'PW']);
  expect(codesOf([column('Data', ['CE1']), column('Data', ['CE2'])])).toEqual(['DAT1', 'DAT2']);
});
