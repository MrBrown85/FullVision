import { expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { readClassObservations } from '../../../data-api/classObservations.ts';
import { readCompetencyScores } from '../../../data-api/competencyScores.ts';
import { toClassId, toCompetencyId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { readLevelByHand } from '../../../data-api/setLevel.ts';
import { readCompetencyInside } from '../model/evidence.ts';
import { levelAt, noteCalled } from './made.ts';

vi.mock(import('../../../data-api/classObservations.ts'), async load => ({
  ...(await load()),
  readClassObservations: vi.fn(),
}));
vi.mock(import('../../../data-api/competencyScores.ts'), async load => ({
  ...(await load()),
  readCompetencyScores: vi.fn(),
}));
vi.mock(import('../../../data-api/setLevel.ts'), async load => ({ ...(await load()), readLevelByHand: vi.fn() }));

const line = toRowId('t1');
const score = (title: string, date: string) => ({
  assessmentId: null,
  title,
  criterion: '',
  score: '3',
  value: 3,
  level: 3,
  date,
  day: date,
});

it('keeps a private note’s words back until Show, and lists it before a score of its day (N2 N4)', () => {
  vi.mocked(readClassObservations).mockReturnValue([
    noteCalled('n1', { type: 'concern', mapLineId: line, text: 'Tired all week' }),
    noteCalled('elsewhere', { mapLineId: toRowId('t2') }),
    noteCalled('another', { mapLineId: line, studentId: toStudentId('ben') }),
  ]);
  vi.mocked(readCompetencyScores).mockReturnValue({
    mapLineId: line,
    method: 'Average',
    canDo: '',
    next: '',
    awaitsWording: false,
    scores: [score('Later', '2026-10-09'), score('Same day', '2026-10-04')],
    run: null,
    byType: [],
  });
  const choices = [{ level: 4 as const, name: 'Extending', meaning: '', isWorkedOut: false }];
  const set = { level: 4 as const, reason: 'Seen in class' };
  vi.mocked(readLevelByHand).mockReturnValue({ set, workedOut: levelAt(3), choices });
  noteChoice();
  const read = (...uncovered: string[]) =>
    readCompetencyInside(toClassId('eng'), toStudentId('ana'), toCompetencyId('c'), 'Proficient', ...uncovered);
  const { evidence, explained } = read();
  expect(evidence.map(each => (each.kind === 'score' ? each.title : each.kind))).toEqual(['Later', 'note', 'Same day']);
  expect(JSON.stringify(evidence)).not.toContain('Tired');
  expect(JSON.stringify(read('ana|n1').evidence)).toContain('Tired');
  expect(explained).toBe('Competency level: Average. Overridden to Extending: Seen in class.');
});
