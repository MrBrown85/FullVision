import { beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readCourseGrade, readGroupAverages, readPieceGroups } from '../../../data-api/pieceGroups.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { readGradesTab } from '../model/grades.ts';
import { OUTLOOK, pieceCalled } from './made.ts';

vi.mock(import('../../../data-api/pieceGroups.ts'), async load => ({
  ...(await load()),
  readCourseGrade: vi.fn(),
  readGroupAverages: vi.fn(),
  readPieceGroups: vi.fn(),
}));
vi.mock(import('../../../data-api/studentPieces.ts'), async load => ({
  ...(await load()),
  readOutlook: vi.fn(),
  readPieces: vi.fn(),
}));

const group = (id: string, weight: number, ...pieces: string[]) => ({
  id,
  name: id,
  weight,
  pieces: pieces.map(toAssessmentId),
  grade: { text: 'B 78%', level: 3 },
  fill: 78,
});
const tab = (by: 'category' | 'date', withClass: 'class' | '' = '') => {
  noteChoice();
  return readGradesTab(toClassId('eng'), toStudentId('ana'), by, 'all', withClass, 'whole');
};

beforeEach(() => {
  vi.mocked(readCourseGrade).mockReturnValue(null);
  vi.mocked(readOutlook).mockReturnValue(OUTLOOK);
  vi.mocked(readGroupAverages).mockReturnValue({ Quizzes: 'B 75%' });
  vi.mocked(readPieceGroups).mockReturnValue([group('Quizzes', 40, 'a', 'b'), group('Practice', 0, 'c')]);
  vi.mocked(readPieces).mockReturnValue([
    pieceCalled('a', { date: '2026-09-04' }),
    pieceCalled('b', { status: 'missing' }),
    pieceCalled('c'),
  ]);
});

it('builds the bar from the categories that count, and says each group’s share and missing work (Q3 Q4 R1)', () => {
  const { grade, parts, said, groups } = tab('category');
  expect(grade.text).toBe('—');
  expect(parts.map(({ name }) => name)).toEqual(['Quizzes']);
  expect(said).toBe('Quizzes B 78%, 40% of the grade');
  expect(groups[0]).toMatchObject({ about: '2 pieces · 40% of the grade', missing: '1 missing' });
  expect(groups[0]?.rows.map(({ title }) => title)).toEqual(['b', 'a']);
});

it('has no class average until it is asked for (Q7)', () => {
  expect(tab('category').groups.map(({ classGrade }) => classGrade)).toEqual(['', '']);
  expect(readGroupAverages).not.toHaveBeenCalled();
  expect(tab('category', 'class').groups.map(({ classGrade }) => classGrade)).toEqual(['Class B 75%', 'Class —']);
});

it('groups by month, the newest first, with no grade (R4)', () => {
  expect(tab('date').groups.map(({ name, grade }) => [name, grade])).toEqual([
    ['October 2026', null],
    ['September 2026', null],
  ]);
});
