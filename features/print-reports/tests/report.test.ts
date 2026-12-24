import { afterEach, expect, it, vi } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import { readReportFeedback } from '../../../data-api/reportFeedback.ts';
import { readReportSaid } from '../../../data-api/reportSaid.ts';
import { readStudentReport } from '../model/report.ts';
import { choose, setRowsOff } from '../model/setup.ts';
import { madeCard, madePiece, madeSaid, madeSetup, madeWork } from './made.ts';

vi.mock(import('../../../data-api/reportCard.ts'), () => ({ readReportCard: vi.fn() }));
vi.mock(import('../../../data-api/reportFeedback.ts'), () => ({ readReportFeedback: vi.fn() }));
vi.mock(import('../../../data-api/reportSaid.ts'), () => ({ readReportSaid: vi.fn() }));
afterEach(() => void vi.resetAllMocks());

const [CLASS, ANA] = [toClassId('c'), toStudentId('ana')];
const [lab, quiz] = [madeWork('Lab'), madeWork('Quiz')];

function read(setup = madeSetup('report-card')) {
  vi.mocked(readReportCard).mockReturnValue({ state: 'here', card: madeCard({ work: [lab, quiz] }) });
  vi.mocked(readReportSaid).mockReturnValue(madeSaid());
  vi.mocked(readReportFeedback).mockReturnValue({
    pieces: [madePiece(lab.id), madePiece(quiz.id)],
    observations: [],
  });
  return readStudentReport(CLASS, ANA, 2, 'Term 2', setup).report;
}

it('every part is read for the one student and report asked for', () => {
  const report = read();
  for (const asked of [readReportCard, readReportSaid, readReportFeedback])
    expect(asked).toHaveBeenCalledWith(CLASS, ANA, 2);
  expect(report).toMatchObject({
    studentId: ANA,
    name: 'Ana One',
    continuedLine: 'Ana One · Science 8 · Block A (continued)',
  });
  expect(report?.parts.map(({ key }) => key)).toEqual([
    'header',
    'proficiency',
    'legend',
    'teacher-narrative',
    'assessments',
    'parent-response',
  ]);
  expect(report?.empty).toEqual(['self-assessment', 'term-attendance']);
});

it('a piece left off the list has no card, and a card has its row’s number only while the list has one (T14 Y18)', () => {
  const off = setRowsOff(madeSetup('report-card'), 'assessments', [{ id: lab.id, name: lab.id }], ANA);
  expect(read(off)?.feedback.pieces.map(({ id }) => id)).toEqual([quiz.id]);
  const numbered = choose(madeSetup('report-card'), 'assessments', 'numbers', true);
  expect(read(numbered)?.feedback.pieces.map(({ number }) => number)).toEqual([1, 2]);
  const grouped = choose(numbered, 'assessments', 'organize', 'competency');
  expect(read(grouped)?.feedback.pieces.map(({ number }) => number)).toEqual([null, null]);
});

it('gives nothing of a class whose grades aren’t in yet (O15)', () => {
  vi.mocked(readReportCard).mockReturnValue({ state: 'coming', card: null });
  expect(readStudentReport(CLASS, ANA, 2, 'Term 2', madeSetup('grades'))).toEqual({ state: 'coming', report: null });
});
