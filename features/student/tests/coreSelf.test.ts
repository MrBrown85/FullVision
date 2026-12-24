import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readCoreSelves } from '../../../data-api/selfAssessments.ts';
import { readCoreSelf } from '../model/coreSelf.ts';

vi.mock(import('../../../data-api/selfAssessments.ts'), async load => ({ ...(await load()), readCoreSelves: vi.fn() }));

it('shows the student’s answer and the teacher’s beside it, and clears only the teacher’s (X5 X7 X8)', () => {
  const said = (step: number, words: string) => ({ step, words, goal: '', at: '2026-10-04' });
  const core = { name: 'Communicating', group: 'Communication', tagged: 0 };
  vi.mocked(readCoreSelves).mockReturnValue({
    term: { number: 1, name: 'Term 1', ends: '2027-01-29' },
    terms: [],
    cores: [
      { ...core, id: 'COM', sent: said(2, 'I ask'), entered: said(3, 'We talked') },
      { ...core, id: 'COL', sent: said(1, ''), entered: null },
      { ...core, id: 'CT', sent: null, entered: null },
    ],
  });
  noteChoice();
  const { rows, status } = readCoreSelf(toClassId('eng'), toStudentId('ana'), '', 'here');
  expect(rows.map(({ answers }) => answers.map(({ by, step }) => `${by} ${step}`))).toEqual([
    ['student 2', 'teacher 3'],
    ['student 1'],
    [],
  ]);
  expect(rows.map(({ canClear }) => canClear)).toEqual([true, false, false]);
  expect([rows[0]?.start.words, status]).toEqual(['We talked', 'Term 1: 2 of 3 answered.']);
});
