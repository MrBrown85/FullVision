import { expect, it } from 'vitest';
import { competencyGroups, scoreColumns } from '../model/gridColumns.ts';
import { madeAssessment, madeColumn } from './made.ts';

const [lab, quiz, talk] = [madeAssessment('Lab'), madeAssessment('Quiz'), madeAssessment('Talk')];

it('gives every score column the same width, but a reading benchmark’s, which holds a word (E5)', () => {
  const reading = madeAssessment('Reading', { scoring: 'dibels' });
  expect(scoreColumns([lab, reading, quiz]).map(({ key, left, width }) => [key, left, width])).toEqual([
    ['Lab', 0, 48],
    ['Reading', 48, 64],
    ['Quiz', 112, 48],
  ]);
});

it('puts an assessment’s competencies side by side, wide enough for its title', () => {
  const codes = (...ids: string[]) => ids.map(id => madeColumn(id));
  const groups = competencyGroups([lab, quiz, talk], [codes('QP1', 'QP2', 'QP3'), codes('PA1'), codes('CO1', 'CO2')]);
  expect(groups.map(({ width }) => width)).toEqual([162, 120, 120]);
  const columns = groups.flatMap(group => group.columns);
  expect(columns.map(({ left }) => left)).toEqual([0, 54, 108, 162, 282, 342]);
  expect(columns.map(({ startsGroup }) => startsGroup)).toEqual([false, false, false, true, true, false]);
  expect(columns.map(({ isAlt }) => isAlt)).toEqual([false, false, false, true, false, false]);
});

it('gives a criterion’s name more room, and leaves out work with no column left', () => {
  const criteria = ['Method', 'Evidence'].map(id => madeColumn(id, { isCode: false }));
  const groups = competencyGroups([lab, quiz], [[], criteria]);
  expect(groups.map(({ assessment, width }) => [assessment.title, width])).toEqual([['Quiz', 192]]);
  expect(groups[0]?.columns[0]).toMatchObject({ left: 0, startsGroup: false, isAlt: false });
});
