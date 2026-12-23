import { expect, it } from 'vitest';
import { datesOf, firstChoices, takes, takesFinal, termChoices, workChoices, workChosen } from '../model/choices.ts';
import { choicesOf, madeClass, madeWork } from './made.ts';

const { terms } = madeClass();
const chosen = (more: Parameters<typeof choicesOf>[0], shown: Parameters<typeof workChosen>[2] = null) => {
  const work = [...madeClass().work, madeWork('undated')];
  return workChosen(madeClass({ work }), choicesOf(more), shown).map(({ id }) => id);
};

it('opens on the class’s grading style (M5)', () => {
  const opened = (gradingStyle: 'letter' | 'both' | 'proficiency') =>
    firstChoices(choicesOf(), { gradingStyle }).scoresAs;
  expect([opened('letter'), opened('both'), opened('proficiency')]).toEqual(['percent', 'proficiency', 'proficiency']);
});

it('offers each term’s year to date, and Shown in the Gradebook only with a filter on (M3 M4)', () => {
  expect(termChoices(terms).map(({ name }) => name)).toEqual(['All Time', 'Term 1 Year to Date', 'Custom Dates']);
  expect(workChoices(null).map(({ id }) => id)).toEqual(['all', 'pick']);
  expect(workChoices([]).map(({ id }) => id)).toEqual(['all', 'shown', 'pick']);
});

it('takes undated work in every year to date, and in Custom Dates only when asked (M3)', () => {
  expect(chosen({ term: '1' })).toEqual(['poem', 'first', 'undated']);
  expect(chosen({ term: 'custom', from: '2026-09-10' })).toEqual(['poem', 'second']);
  expect(chosen({ term: 'custom', to: '2026-09-09', undated: true })).toEqual(['first', 'undated']);
});

it('puts dates given backwards the right way round (M3)', () => {
  expect(datesOf(choicesOf({ term: 'custom', from: '2026-11-01', to: '2026-09-01' }), terms)).toEqual([
    '2026-09-01',
    '2026-11-01',
  ]);
});

it('prints only the work picked, or shown (M4)', () => {
  const only = [madeWork('second').id];
  expect(chosen({ work: 'pick', picked: only })).toEqual(['second']);
  expect(chosen({ work: 'shown' }, only)).toEqual(['second']);
});

it('has a final grade only on the Grades sheet, and not for Custom Dates (M8)', () => {
  expect(takesFinal(choicesOf())).toBe(true);
  expect(takesFinal(choicesOf({ term: 'custom' }))).toBe(false);
  expect(takesFinal(choicesOf({ sheet: 'blank' }))).toBe(false);
});

it('takes only the choices that change the sheet (M2)', () => {
  expect(takes(choicesOf())).toEqual({ work: true, scores: true, finalGrade: true });
  expect(takes(choicesOf({ sheet: 'blank' }))).toEqual({ work: true, scores: false, finalGrade: false });
  expect(takes(choicesOf({ sheet: 'attendance' }))).toEqual({ work: false, scores: false, finalGrade: false });
});
