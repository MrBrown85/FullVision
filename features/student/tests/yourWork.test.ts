import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { readYourWork } from '../model/yourWork.ts';
import { OUTLOOK, pieceCalled } from './made.ts';

vi.mock(import('../../../data-api/studentPieces.ts'), async load => ({
  ...(await load()),
  readOutlook: vi.fn(),
  readPieces: vi.fn(),
}));

it('lists the newest first, with what a missing piece adds, narrowed to one competency (H1 H2 H3 H5)', () => {
  const ask = toCompetencyId('ask');
  vi.mocked(readOutlook).mockReturnValue(OUTLOOK);
  vi.mocked(readPieces).mockReturnValue([
    pieceCalled('old', { date: '2026-09-04', competencyIds: [ask], category: 'Labs' }),
    pieceCalled('owed', { status: 'missing', gain: 4 }),
  ]);
  noteChoice();
  const work = (competency: string) => readYourWork(toClassId('eng'), toStudentId('ana'), 'all', competency);
  expect(work('').map(({ about, gain }) => [about, gain])).toEqual([
    ['Was due Oct 4', '+4% when it’s in'],
    ['Sep 4 · Labs', ''],
  ]);
  expect(work('ask').map(({ title }) => title)).toEqual(['old']);
});
