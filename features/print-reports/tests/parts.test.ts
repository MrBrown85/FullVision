import { afterEach, expect, it, vi } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readReportCard } from '../../../data-api/reportCard.ts';
import { firstReportChoices } from '../model/choices.ts';
import { readReportParts } from '../model/parts.ts';
import { madeCard, madeWork } from './made.ts';

vi.mock(import('../../../data-api/reportCard.ts'), () => ({ readReportCard: vi.fn() }));
afterEach(() => void vi.mocked(readReportCard).mockReset());

const read = () => readReportParts(toClassId('c'), toStudentId('s'), 2, 'Term 2', firstReportChoices());

it('gives every part of the report asked for', () => {
  vi.mocked(readReportCard).mockReturnValue({ state: 'here', card: madeCard({ work: [madeWork('Lab')] }) });
  const { state, parts } = read();
  expect(readReportCard).toHaveBeenCalledWith('c', 's', 2);
  expect(state).toBe('here');
  expect(parts).toMatchObject({
    continuedLine: 'Ana One · Science 8 · Block A (continued)',
    courseGrade: { grade: 'Proficient · B 75%' },
    categories: { gradeTitle: 'Grade' },
    competencies: { nameTitle: 'Competency' },
    assessments: { title: 'Assessments' },
  });
});

it('gives no part of a report that isn’t in yet, and says why', () => {
  vi.mocked(readReportCard).mockReturnValue({ state: 'coming', card: null });
  expect(read()).toEqual({ state: 'coming', parts: null });
});
