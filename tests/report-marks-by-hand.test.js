/**
 * A grade: the marks a printed report gives, worked by hand on small classes: a points piece at its own percent, one
 * competency marked on two rows of a rubric, the level a teacher set by hand, and which piece is named best. Each is read from
 * today's data and from the data the live site has. The old computer app's report said the same (its test report.test.js,
 * until Dec 29, 2026).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handMade, LAYERS } from './helpers/hand-made-class.js';

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-11-02T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const QUIZ = { id: 'quiz', date: '2026-10-01', scoreMode: 'points', maxPoints: 20 };
const LAB = { id: 'lab', date: '2026-10-05' };
const competencyOn = ({ loose, folders }) => [...folders.flatMap(({ competencies }) => competencies), ...loose][0];

describe.each(LAYERS)('from %s', (_name, read) => {
  // 17 of 20 is 85%, which is Proficient. The level alone would print Proficient's own 75%.
  it.each([
    ['letter', { score: '17', outOf: '20', percent: '85%' }],
    ['both', { score: '17', outOf: '20', percent: '85%' }],
    ['proficiency', { score: '17', outOf: '20', percent: '' }],
  ])('17 of 20 prints as its own percent in a %s class', async (style, said) => {
    const { card } = await read(handMade({ style, work: [QUIZ], marks: [['quiz', 't1', 17, 0]] }), 1);
    expect(card.work[0]).toMatchObject(said);
    if (style !== 'proficiency') expect(competencyOn(card).marks[0].percent).toBe('85%');
  });

  // 17 of 20 is 85%; a 3+ is a third of the way from 75% to 100%, 83.3%. By level alone the 3+ is the higher.
  it.each([
    ['letter', 'quiz'],
    ['both', 'quiz'],
    ['proficiency', 'lab'],
  ])('the best work in a %s class is the %s, by what the report prints', async (style, best) => {
    const marks = [
      ['quiz', 't1', 17, 0],
      ['lab', 't1', 3, 1],
    ];
    const { card } = await read(handMade({ style, work: [QUIZ, LAB], marks }), 1);
    expect(card.bestFirst[0]).toBe(best);
    expect(card.lowestFirst[0]).not.toBe(best);
  });

  // Two rows of a rubric on one competency.
  const rows = ['thesis', 'evidence'].map(id => ({
    id,
    name: id,
    tagIds: ['t1'],
    levels: { 1: '', 2: '', 3: '', 4: '' },
  }));
  const rubrics = { essay: { id: 'essay', name: 'Essay', criteria: rows } };
  const essay = marks =>
    handMade({
      work: [{ ...LAB, rubricId: 'essay' }],
      rubrics: ['essay'],
      marks: marks.map(([row, ...mark]) => ['lab', row, ...mark]),
    });

  it('rows that disagree print the lowest, as the Gradebook does', async () => {
    const { card } = await read(
      essay([
        ['thesis', 4, 0],
        ['evidence', 1, 0],
      ]),
      1,
      rubrics,
    );
    expect(competencyOn(card).marks).toMatchObject([{ id: 'lab', score: 'Emerging' }]);
  });

  it('rows that agree print the one level, with its +', async () => {
    const { card } = await read(
      essay([
        ['thesis', 3, 1],
        ['evidence', 3, 1],
      ]),
      1,
      rubrics,
    );
    expect(competencyOn(card).marks).toMatchObject([{ id: 'lab', score: 'Proficient +' }]);
  });

  // 2, 2, 4 and 4: the Mean is 3, though the newest two are both 4. Set by hand, it is what the teacher set.
  it.each([
    ['the Mean', {}, 'Proficient'],
    [
      'the level the teacher set by hand',
      { x: { s1: { level: 2, reason: 'Talked it over', date: '2026-10-30' } } },
      'Developing',
    ],
  ])('a competency prints %s', async (_, byHand, said) => {
    const days = { a: '2026-09-10', b: '2026-09-15', c: '2026-10-15', d: '2026-10-30' };
    const work = Object.entries(days).map(([id, date]) => ({ id, date }));
    const marks = Object.keys(days).map((id, at) => [id, 't1', at < 2 ? 2 : 4, 0]);
    const { card } = await read(handMade({ work, marks, byHand }), 1);
    expect(competencyOn(card)).toMatchObject({ now: said, word: said });
  });
});
