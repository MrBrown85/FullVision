/**
 * A grade: the marks on the paper a student takes home, worked out by hand and read off the page as it is drawn: which box of
 * a rubric is ticked, with its + or −, the mark at the top, and the score of work marked by points or Complete. On the
 * rubric and score sheets, and on a report's feedback cards; from today's data and from the data the live site has. The old
 * computer app's sheets were held to these before it was deleted (Dec 29, 2026), by tests/rubric.test.js and report.test.js.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { readSheets } from '../data-api/rubricSheets.ts';
import { readReportFeedback as readLiveFeedback } from '../data-api/reportFeedback.ts';
import { readSheets as readLiveSheets } from '../data-api/rubricSheets.ts';
import { Card } from '../features/print-reports/web/Cards.tsx';
import { SheetPaper } from '../features/rubric-print/web/RubricSheet.tsx';
import { BC_LETTER_BAND_PERCENTS, DEFAULT_GRADING_SCALE } from '../shared/constants.ts';
import { handMade, LAYERS } from './helpers/hand-made-class.js';
import { openReported } from './helpers/reported-class.js';
import { openOnNewLayer, studentOn } from './helpers/reported-on-new-layer.js';

beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const row = (id, name, tag, displayOrder) => ({
  ...{ id, name, competencyId: tag, tagIds: [tag], displayOrder },
  levels: { 1: `${name} at 1`, 2: `${name} at 2`, 3: `${name} at 3`, 4: `${name} at 4` },
});
const RUBRICS = {
  lab: { id: 'lab', name: 'Lab Rubric', criteria: [row('inquiry', 'Inquiry', 't1', 0), row('talk', 'Talk', 't2', 1)] },
  one: { id: 'one', name: 'One Point', style: 'single_point', criteria: [row('claim', 'Claim', 't1', 0)] },
};

/** Ana's one piece, marked so. */
const marked = (piece, marks, more) =>
  handMade({
    ...{ competencies: 2, rubrics: ['lab', 'one'] },
    work: [{ id: 'a', title: 'Cell Lab', date: '2026-10-03', tagIds: ['t1', 't2'], ...piece }],
    marks: marks.map(mark => ['a', ...mark]),
    ...more,
  });

const drawn = element => parseHTML(`<html><body>${renderToStaticMarkup(element)}</body></html>`).document.body;
const PARTS = { overall: true, feedback: true, criterionComments: true, codes: false, checks: true };
const sheetDrawn = (sheet, include) =>
  drawn(
    createElement(SheetPaper, { ...{ sheets: [sheet], size: 'full', text: 12 }, include: { ...PARTS, ...include } }),
  );
const cardDrawn = feedback =>
  drawn(
    createElement(Card, {
      ...{ feedback, at: 0, type: 9 },
      cut: { from: 0, to: feedback.pieces[0].rubric?.rows.length ?? 0 },
    }),
  );

/** Each row's boxes in the order they are drawn, the words of each run together. */
const boxes = page =>
  [...page.querySelectorAll('tbody tr')].map(line =>
    [...line.querySelectorAll('td')].map(box => box.textContent.trim()),
  );

const FROM = [
  ['today’s data', openReported, id => id, readSheets, readReportFeedback],
  ['the live site', openOnNewLayer, studentOn, readLiveSheets, readLiveFeedback],
];

const readersOf = (open, who, sheets, feedback) => ({
  sheetOf: async kept => sheets(await open(kept, RUBRICS), 'a', [who('x')], 'preferred')[0],
  cardOf: async kept => feedback(await open(kept, RUBRICS), who('x'), 1),
});

// Inquiry is Proficient −, Talk has nothing. The mark is Inquiry's alone.
const partly = marked({ rubricId: 'lab' }, [
  ['inquiry', 3, -1, { note: 'Clear method.', critNote: 'Label the variables.' }],
]);
const TICKED = [
  ['Inquiry at 4', '✓−Inquiry at 3', 'Inquiry at 2', 'Inquiry at 1'],
  ['CommentLabel the variables.'],
  ['Talk at 4', 'Talk at 3', 'Talk at 2', 'Talk at 1'],
];

describe.each(FROM)('a rubric, from %s', (_name, ...from) => {
  const { sheetOf, cardOf } = readersOf(...from);

  it('a rubric sheet ticks only the level given, with its −, and nothing on a row not marked', async () => {
    const sheet = await sheetOf(partly);
    const page = sheetDrawn(sheet);
    expect(boxes(page)).toEqual(TICKED);
    expect([...page.querySelectorAll('[data-given]')].map(box => box.textContent)).toEqual(['✓−Inquiry at 3']);
    expect(sheet.mark).toEqual({ text: 'Proficient −', word: '' });
    expect(page.textContent).toContain('Clear method.');
    const less = sheetDrawn(sheet, { criterionComments: false, overall: false }).textContent;
    expect(less).not.toContain('Label the variables.');
    expect(less).not.toContain('Proficient −');
  });

  it('a feedback card ticks the same', async () => {
    const page = cardDrawn(await cardOf(partly));
    expect(boxes(page)).toEqual([TICKED[0], ['Comment Label the variables.'], TICKED[2]]);
    expect(page.textContent).toContain('Feedback Clear method.');
  });

  it('a + is ticked as one, and a level with neither as itself', async () => {
    const kept = marked({ rubricId: 'lab' }, [
      ['inquiry', 2, 1],
      ['talk', 4, 0],
    ]);
    const ticks = [...sheetDrawn(await sheetOf(kept)).querySelectorAll('[data-given]')].map(box => box.textContent);
    expect(ticks).toEqual(['✓+Inquiry at 2', '✓Talk at 4']);
  });
});

describe.each(FROM)('other rows of levels, from %s', (_name, ...from) => {
  const { sheetOf } = readersOf(...from);

  it('a single-point rubric names the level over the standard, between Work On and Went Beyond', async () => {
    const written = { critNote: 'Cite the page.', critBeyond: 'Two sources.' };
    const both = await sheetOf(marked({ rubricId: 'one' }, [['claim', 3, 1, written]]));
    expect(boxes(sheetDrawn(both))).toEqual([
      ['Cite the page.', expect.stringMatching(/Proficient \+.*Claim at 3/), 'Two sources.'],
    ]);
    const bare = boxes(sheetDrawn(both, { criterionComments: false }));
    expect(bare).toEqual([[expect.stringMatching(/Proficient \+.*Claim at 3/)]]);
    // Nobody wrote what went beyond, so there is no such column.
    const one = await sheetOf(marked({ rubricId: 'one' }, [['claim', 2, 0, { critNote: 'Cite the page.' }]]));
    expect(boxes(sheetDrawn(one))).toEqual([['Cite the page.', expect.stringMatching(/Developing.*Claim at 3/)]]);
  });

  it('work with no rubric has a row for each competency, and with none of those either one Overall', async () => {
    const byCompetency = await sheetOf(
      marked({}, [
        ['t1', 2, 0, { critNote: 'Try again.' }],
        ['t2', 4, -1],
      ]),
    );
    expect(byCompetency.rows.map(({ given, comment }) => [given, comment])).toEqual([
      ['Developing', 'Try again.'],
      ['Extending −', ''],
    ]);
    const overall = await sheetOf(marked({ tagIds: [] }, [['overall', 3, 1]]));
    expect(overall.rows.map(({ name, given }) => [name, given])).toEqual([['Overall', 'Proficient +']]);
  });
});

describe.each(FROM)('a score, from %s', (_name, ...from) => {
  const { sheetOf, cardOf } = readersOf(...from);

  it('points print out of the most with their percent, on a sheet and on a card', async () => {
    const kept = marked({ scoreMode: 'points', maxPoints: 20 }, [
      ['t1', 17, 0, { note: 'Good.' }],
      ['t2', 17, 0],
    ]);
    expect((await sheetOf(kept)).mark).toEqual({ text: '17 / 20', word: '85%' }); // 17 / 20 = 0.85
    expect(sheetDrawn(await sheetOf(kept)).textContent).toContain('17 / 20');
    expect(sheetDrawn(await sheetOf(kept), { overall: false }).textContent).not.toContain('17 / 20');
    expect(cardDrawn(await cardOf(kept)).textContent).toContain('17 out of 2085% · Points');
  });

  it.each([
    [1, 'Complete', '✓Complete'],
    [0, 'Incomplete', 'Incomplete'],
  ])('a Complete mark of %i prints as %s, and counts as scored', async (score, word, box) => {
    const kept = marked({ scoreMode: 'complete', maxPoints: 1 }, [
      ['t1', score, 0, { note: 'Seen.' }],
      ['t2', score, 0],
    ]);
    expect(await sheetOf(kept)).toMatchObject({ mark: { text: word }, isScored: true });
    const page = cardDrawn(await cardOf(kept));
    expect(page.textContent).toContain(`${box}Feedback Seen.`);
    expect(page.textContent.includes('✓')).toBe(score === 1);
  });

  it.each([
    ['NS', 'Missing'],
    ['EXC', 'Excused'],
  ])('%s work prints %s, and no score', async (status, word) => {
    const kept = marked({ scoreMode: 'points', maxPoints: 20 }, [], { statuses: { 'x:a': status } });
    const sheet = await sheetOf(kept);
    expect(sheet).toMatchObject({ mark: null, status: word, isScored: false });
    expect(sheetDrawn(sheet).textContent).toContain(word);
  });
});

/**
 * On BC's letter bands a Proficient − is 73% and an Extending 100%, so the piece is (73 + 100) / 2 = 86.5%, printed 87%, an A.
 * It is all there is in its category, so the category prints the same. Averaging the levels first would give 86%.
 */
describe('a rubric piece alone in its category', () => {
  const kept = marked(
    { rubricId: 'lab' },
    [
      ['inquiry', 3, -1],
      ['talk', 4, 0],
    ],
    {
      style: 'letter',
      config: {
        gradingScale: { boundaries: DEFAULT_GRADING_SCALE.boundaries, percents: { ...BC_LETTER_BAND_PERCENTS } },
      },
    },
  );

  it.each(LAYERS)('has the category’s percent on the report, from %s', async (_name, read) => {
    const { card } = await read(kept, 1, RUBRICS);
    // Out of 4 it is (2.67 + 4) / 2 = 3.3.
    expect(card.work).toMatchObject([{ score: '3.3', outOf: '4', percent: '87%' }]);
    expect(card.categories).toMatchObject([{ grade: 'A 87%' }]);
    expect(card.courseGrade).toBe('A 87%');
  });

  it.each(FROM)('has it on its rubric sheet, from %s', async (_name, open, who, sheets) => {
    const [sheet] = sheets(await open(kept, RUBRICS), 'a', [who('x')], 'preferred');
    expect(sheet.mark).toEqual({ text: '87%', word: '' }); // a Letter class has no word beside it
  });
});

/** Marks kept before each criterion had its own (docs/DECISIONS.md, "Rubric criteria score on their own") are by competency. */
it('a criterion has the level its competencies share, its own before theirs, and none with no marks', () => {
  const lab = { ...RUBRICS.lab, criteria: [{ ...row('inquiry', 'Inquiry', 't1', 0), tagIds: ['t1', 't2'] }] };
  const givenOn = marks => {
    const kept = marked({ rubricId: 'lab' }, marks, { rubrics: ['lab'] });
    return readSheets(openReported(kept, { lab }), 'a', ['x'], 'preferred')[0].rows[0].given;
  };
  const shared = ['t1', 't2'].map(tag => [tag, 3, 1]);
  expect(givenOn(shared)).toBe('Proficient +');
  expect(givenOn([['inquiry', 2, -1], ...shared])).toBe('Developing −');
  expect(givenOn([])).toBe('');
});
