import { expect, it } from 'vitest';
import type { CompetencyChoices } from '../model/choices.ts';
import { firstReportChoices } from '../model/choices.ts';
import { standingTable } from '../model/competencies.ts';
import { madeCard, madeCompetency } from './made.ts';

const { competencies: first } = firstReportChoices();
const card = madeCard();
const table = (choices: Partial<CompetencyChoices> = {}, of = card) => standingTable(of, { ...first, ...choices });
const lines = (choices: Partial<CompetencyChoices> = {}, of = card) =>
  table(choices, of)?.groups.map(({ heading, rows }) => [heading, ...rows.map(row => `${row.name}: ${row.now}`)]);

it('prints a folder that counts as one on one row, with how many it holds', () => {
  expect(table()?.groups[0]?.rows[0]).toMatchObject({ name: 'Inquiry', count: '2 competencies', competencyId: null });
  expect(lines()).toEqual([
    ['', 'Inquiry: Word 2 · 50%'],
    ['Other Competencies', 'Communicating: —'],
  ]);
});

it('prints each competency under its folder, the lowest first, and the words alone with Percent off', () => {
  expect(lines({ rows: 'competencies', order: 'lowest first', percent: false, withNoEvidence: false })).toEqual([
    ['Inquiry', 'Planning: Word 1', 'Questioning: Word 3'],
  ]);
});

it('puts rows with no evidence last', () => {
  const loose = [madeCompetency('None', null), madeCompetency('High', 4), madeCompetency('Low', 1)];
  const flat = madeCard({ folders: [], loose });
  expect(lines({ order: 'lowest first' }, flat)).toEqual([['', 'Low: Word 1 · 25%', 'High: Word 4 · 100%', 'None: —']]);
});

it('leaves a row off by its id, with a heading that has none left, and keeps Overall as it was', () => {
  const [planning, questioning] = [madeCompetency('Planning', 1).id, madeCompetency('Questioning', 3).id];
  const left = table({ rows: 'competencies', leftOff: [planning, questioning] });
  expect(left?.groups.map(({ heading }) => heading)).toEqual(['Other Competencies']);
  expect(left?.overall?.now).toBe('Proficient · B 75%');
});

it('is a table of groups only when every row is a folder’s, and nothing when no row has evidence', () => {
  expect(table()?.nameTitle).toBe('Competency');
  expect(table({ withNoEvidence: false })?.nameTitle).toBe('Group');
  expect(table({ withNoEvidence: false }, madeCard({ folders: [] }))).toBeNull();
});
