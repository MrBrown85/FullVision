import { expect, it } from 'vitest';
import { competencyGroups, longReadings, scoreColumns } from '../model/gridColumns.ts';
import { readingWidth } from '../model/gridSize.ts';
import { madeAssessment, madeColumn, madeShown, madeStudent } from './made.ts';

const [lab, quiz, talk] = [madeAssessment('Lab'), madeAssessment('Quiz'), madeAssessment('Talk')];

it('gives every score column the same width, but a reading benchmark’s with a long word in it (E5)', () => {
  const [reading, short] = [
    madeAssessment('Reading', { scoring: 'dibels' }),
    madeAssessment('Short', { scoring: 'dibels' }),
  ];
  expect(
    scoreColumns([lab, reading, quiz, short], ['Reading']).map(({ key, left, width }) => [key, left, width]),
  ).toEqual([
    ['Lab', 0, 48],
    ['Reading', 48, 58],
    ['Quiz', 106, 48],
    ['Short', 154, 48],
  ]);
  // The word as this computer draws it and its line: never narrower than the others.
  expect([readingWidth(57.3), readingWidth(60), readingWidth(20)]).toEqual([58, 61, 48]);
  expect(scoreColumns([reading], ['Reading'], 61)[0]?.width).toBe(61);
});

it('finds the benchmarks with a long word in them: Intensive or Strategic, not Core, Above or Missing (E5)', () => {
  const work = ['1', '2', '3', '4', 'M'].map(id => madeAssessment(id, { scoring: 'dibels' }));
  const shown = (_: string, id: string) =>
    id === 'M' ? madeShown({ kind: 'missing', text: 'M' }) : madeShown({ kind: 'dibels', level: Number(id) });
  expect(longReadings([...work, lab], [madeStudent('Teddy')], shown)).toEqual(['1', '2']);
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
