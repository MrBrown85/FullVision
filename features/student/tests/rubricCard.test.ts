import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readHandIns } from '../../../data-api/studentHandIns.ts';
import { readPieces } from '../../../data-api/studentPieces.ts';
import { readRubricCard } from '../model/rubricCard.ts';
import { pieceCalled } from './made.ts';

vi.mock(import('../../../data-api/marks.ts'), async load => ({ ...(await load()), readMark: vi.fn() }));
vi.mock(import('../../../data-api/marking.ts'), async load => ({ ...(await load()), readMarking: () => null }));
vi.mock(import('../../../data-api/studentHandIns.ts'), async load => ({ ...(await load()), readHandIns: vi.fn() }));
vi.mock(import('../../../data-api/studentPieces.ts'), async load => ({ ...(await load()), readPieces: vi.fn() }));

it('says a grade kept back is a draft, and says nothing of work still to grade (S11 S12)', () => {
  const id = toAssessmentId('a');
  const mark = { levels: {}, points: 9, complete: null, status: null, locked: false, comment: 'Clear graphs' };
  vi.mocked(readMark).mockReturnValue(mark);
  vi.mocked(readPieces).mockReturnValue([pieceCalled('a', { score: '90%', points: '9 / 10' })]);
  const card = (state: 'toGrade' | 'toReturn') => {
    const sent = { pages: [], writing: [], links: [], isOnPaper: false, title: 'a', at: '', day: '' };
    const given = { mark: '9/10', level: 4, isDraft: true, competencyIds: [], categoryId: null };
    vi.mocked(readHandIns).mockReturnValue([{ ...sent, ...given, assessmentId: id, state }]);
    noteChoice();
    return readRubricCard(toClassId('eng'), toStudentId('ana'), id);
  };
  expect(card('toReturn')).toMatchObject({ isDraft: true, percent: '90%', feedback: 'Clear graphs', notGraded: '' });
  expect(card('toGrade')).toMatchObject({ notGraded: 'Not graded yet.', feedback: '' });
});
