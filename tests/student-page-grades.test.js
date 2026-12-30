/**
 * A grade: what layer/grades/ makes of a student's own page (layer/student-page/) is what it makes of their teacher's
 * class, on work given back to them: each piece, each competency, the overall, the letter and %, each category and the
 * month's change. FC_RUNS sets how many made-up classes, FC_SEED which.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pageReply } from '../layer/student-page/page.ts';
import { gradesOnPage } from '../layer/student-page/student-grades.ts';
import { CID, dice, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import { heldOf, openClass, teachers } from './helpers/student-beside-teacher.js';

const RUNS = Number(process.env.FC_RUNS || 100);
const SEED = Number(process.env.FC_SEED || 20261230);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => vi.useRealTimers());

/** One student's page, in the shape of teachers(). A piece with no result is not named under a competency. */
function theirs(reply) {
  const { result, learning } = gradesOnPage(reply);
  const { overall, trend, categories, competencies } = learning;
  const work = reply.assessments
    .map(({ id }) => ({ id, kind: 'back', result: result(id) }))
    .filter(each => each.result.text);
  const isNamed = each => work.some(({ id }) => id === each.work);
  return {
    work,
    shown: {
      overall: { text: overall.text, level: overall.level },
      letter: overall.letter && [overall.letter.grade, overall.letter.pct],
      month: trend,
      categories: categories.map(({ id, text, level }) => [id, text, level]),
      competencies: Object.fromEntries(
        competencies.map(({ id, text, level, on }) => [
          id,
          {
            text,
            level,
            on: on
              .filter(isNamed)
              .map(each => [each.work, each.text])
              .sort(),
          },
        ]),
      ),
      work: Object.fromEntries(work.map(({ id, result: { text, level } }) => [id, [text, level ?? null]])),
    },
  };
}

/** Not sent with the page: a total of the student's own on work since marked Missing. */
function withoutTotalsUnderMissing(odd) {
  for (const { parts, returned } of Object.values(odd.marks))
    if (parts['status/']?.put === 'missing')
      for (const { part, put } of returned.given ?? []) if (part === 'score') put.outOf = null;
  return odd;
}

/** How many figures and words are in it. */
const counted = shown =>
  shown && typeof shown === 'object'
    ? Object.values(shown)
        .map(counted)
        .reduce((a, b) => a + b, 0)
    : 1;

it('a student has the grades their teacher has, whatever a class has been given', async () => {
  const d = dice(SEED);
  let compared = 0;
  for (let run = 0; run < RUNS; run++) {
    const odd = withoutTotalsUnderMissing(oddClass(d, 5));
    const parts = await openClass(CID, heldOf(CID, STUDENTS, odd));
    for (const student of STUDENTS) {
      const { work, shown } = theirs(pageReply(parts, { classId: CID, student }));
      expect(shown, JSON.stringify({ run, student })).toEqual(teachers(parts, CID, student, { work }));
      compared += counted(shown);
    }
  }
  if (process.env.FC_RUNS)
    process.stderr.write(`Grades compared: ${compared}, in ${RUNS} made-up classes. Differ: 0.\n`);
});

/* Worked by hand. 2 am UTC on November 16 is still November 15 in Vancouver, 30 days before December 15 (TODAY). So a
   level set then was already theirs a month ago, though the work of November 1 says Developing, and nothing has changed
   since. One set at noon on November 16 is a change. */
it('a level set by hand in the evening is from that evening, where the class is', async () => {
  const odd = oddClass(dice(3), 5);
  Object.assign(odd.settings, { style: 'proficiency', coursesEqual: false, categories: [] });
  odd.settings.competencies = [{ id: 't0', folder: null, course: 'c1' }];
  const piece = { id: 'a0', made: 1, date: '2026-11-01', isDraft: false, scoring: 'levels', outOf: null, dropped: 0 };
  odd.pieces = [{ ...piece, factor: 1, category: null, competencies: ['t0'], rubric: null }];
  const given = [{ part: 'level', competency: 't0', put: { level: 2, sign: 0 } }];
  Object.assign(odd, { marks: { 's1/a0': { parts: {}, returned: { given } } }, set: {} });
  const trendWithSet = async at => {
    odd.set = at ? { 's1/t0': { level: 4, day: at.slice(0, 10) } } : {};
    const held = heldOf(CID, ['s1'], odd);
    if (at) held.things.find(({ thing }) => thing === 'progress').fields.level.at = at;
    const { overall, trend } = gradesOnPage(
      pageReply(await openClass(CID, held), { classId: CID, student: 's1' }),
    ).learning;
    return [overall.text, trend];
  };
  expect(await trendWithSet(null)).toEqual(['Developing', null]);
  expect(await trendWithSet('2026-11-16T02:00:00.000Z')).toEqual(['Extending', null]);
  expect(await trendWithSet('2026-11-16T20:00:00.000Z')).toEqual(['Extending', { dir: 1, from: 'Developing' }]);
});

/* Worked by hand. On this scale Extending counts as 100% and Developing as 63%: two rows alike are (100 + 63) ÷ 2, 81.5, so
   82%. Both at Developing are 63%. */
it('a piece reads the same way given another grade: a first version’s, or the one from before; one not back has none', async () => {
  const odd = oddClass(dice(3), 5);
  Object.assign(odd.settings, { style: 'letter', categories: [] });
  odd.scale.percents = { 4: 100, '4-': 92, '3+': 86, 3: 80, '3-': 73, '2+': 67, 2: 63, '2-': 55, '1+': 50, 1: 45 };
  const rows = ['r1', 'r2'].map(key => ({ key, weight: 1, points: [1, 2, 3, 4], competencies: [] }));
  const piece = { id: 'a0', made: 1, date: '2026-12-01', isDraft: false, scoring: 'levels', outOf: null, dropped: 0 };
  odd.pieces = [{ ...piece, factor: 1, category: null, competencies: [], rubric: { rows, competencies: [] } }];
  const at = (criterion, level) => ({ part: 'level', criterion, put: { level, sign: 0 } });
  Object.assign(odd, { marks: { 's1/a0': { parts: {}, returned: { given: [at('r1', 2), at('r2', 2)] } } }, set: {} });
  const reply = pageReply(await openClass(CID, heldOf(CID, ['s1'], odd)), { classId: CID, student: 's1' });
  const page = gradesOnPage(reply);
  const first = { v: 1, value: null, criteria: { r1: { value: 4, modifier: 0 }, r2: { value: 2, modifier: 0 } } };
  expect(page.result('a0').text).toBe('63%');
  expect(page.result('a0', first).text).toBe('82%');
  expect(page.result('a0').text).toBe('63%');

  const [sent] = reply.assessments;
  const early = gradesOnPage({ ...reply, assessments: [{ ...sent, returned_at: null }] });
  expect(sent.grade).toBeTruthy();
  expect([early.result('a0').kind, early.learning.overall.text]).toEqual(['none', '']);
});
