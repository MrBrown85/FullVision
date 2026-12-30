/**
 * A grade: what a printed report leaves out. Work dated after the report's last day is not on it, and moves no grade on it:
 * the day itself is in, the day after is not. And in a Proficiency or Both class no number stands behind a proficiency word
 * anywhere on the paper: the report, its feedback pages and a rubric sheet. Read off the paper as it is drawn, on the new
 * layer the live site runs on. The old computer app's rules, held by its tests (report.test.js,
 * student-facing-proficiency.test.js) until Dec 29, 2026.
 */
import { parseHTML } from 'linkedom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'fern-class';
let app;
beforeAll(async () => {
  useDoor();
  app = {
    ...(await import('../data-api/rubricSheets.ts')),
    ...(await import('../features/print-reports/model/report.ts')),
    ...(await import('../features/print-reports/model/partList.ts')),
    ...(await import('../features/print-reports/model/setup.ts')),
    ...(await import('../features/print-reports/tests/made.ts')),
    ...(await import('../features/print-reports/web/ReportSheets.tsx')),
    ...(await import('../features/rubric-print/web/RubricSheet.tsx')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const terms = [
  { number: 1, name: 'Fall', starts: '2026-09-08', ends: '2026-11-27' },
  { number: 2, name: 'Winter', starts: '2026-11-30', ends: '2027-01-29' },
];
/** Work on one competency: [id, title, day, level, + or −]. */
const open = (style, work) =>
  openOnDoor({
    id: CLASS,
    fields: { name: 'Science 8', grade: '8', gradingStyle: style, method: 'average', terms },
    things: [
      ['category', 'labs', { name: 'Labs', weight: 100 }],
      ['competency', 'plan', { name: 'Planning' }],
      ['rubric', 'sheet', { name: 'Lab Rubric' }],
      ['criterion', 'row', { rubric: 'sheet', name: 'Method', competencies: ['plan'], words: { 3: 'Clear steps' } }],
      ...work.map(([id, title, assigned]) => [
        'assessment',
        id,
        { title, assigned, category: 'labs', rubric: 'sheet', competencies: ['plan'], scoring: 'levels' },
      ]),
      ...studentNamed('ash', 'Ash', 'Lake'),
    ],
    marks: work.flatMap(([id, , , level, sign = 0]) =>
      level
        ? [
            { student: 'ash', work: id, part: 'level', criterion: 'row', put: { level, sign } },
            { student: 'ash', work: id, part: 'comment', put: `About ${id}.` },
          ]
        : [],
    ),
  });

const pageOf = element => parseHTML(`<html><body>${renderToStaticMarkup(element)}</body></html>`).document.body;
/** All the words on it, and those read aloud. */
const wordsOf = page =>
  [...page.querySelectorAll('*')]
    .flatMap(one => [
      ...[...one.childNodes].filter(({ nodeType }) => nodeType === 3).map(({ textContent }) => textContent),
      one.getAttribute('aria-label') ?? '',
      one.getAttribute('title') ?? '',
    ])
    .filter(words => words.trim())
    .join('\n');

function reportOn(number, setup) {
  const { report } = app.readStudentReport(CLASS, 'ash', number, terms[number - 1].name, setup);
  return { report, words: wordsOf(pageOf(createElement(app.ReportToMeasure, { report }))) };
}

describe('the report’s last day', () => {
  // Proficient up to the last day of Fall, and Emerging after it.
  const WORK = [
    ['one', 'Seed Lab', '2026-10-05', 3],
    ['two', 'Root Lab', '2026-11-27', 3],
    ['three', 'Leaf Lab', '2026-11-28', 1],
    ['four', 'Stem Lab', '2026-12-10', 1],
    ['five', 'Bark Lab', '2027-01-20', 0],
  ];
  const listed = (number, range) => {
    const setup = app.choose(app.madeSetup('grades'), 'assessments', 'range', range);
    const { report } = reportOn(number, setup);
    const list = { ...report, feedback: { ...report.feedback, pieces: [] } };
    const words = wordsOf(pageOf(createElement(app.ReportToMeasure, { report: list })));
    return WORK.map(([, title]) => title).filter(title => words.includes(title));
  };

  it.each(['term', 'all', 'last10'])('work up to and on it is listed, and none after it: %s', async range => {
    await open('proficiency', WORK);
    expect(listed(1, range)).toEqual(['Seed Lab', 'Root Lab']);
  });

  it('the next report lists the year so far, or its own term’s, and nothing dated later than today', async () => {
    await open('proficiency', WORK);
    expect(listed(2, 'all')).toEqual(['Seed Lab', 'Root Lab', 'Leaf Lab', 'Stem Lab']);
    expect(listed(2, 'term')).toEqual(['Stem Lab']);
  });

  // 3 and 3 are 75%. With 1 and 1 after them, 50%.
  it.each([
    ['proficiency', 'Proficient', 'Developing'],
    ['both', 'Proficient · B 75%', 'Developing · C- 50%'],
    ['letter', 'B 75%', 'C- 50%'],
  ])('its grade in a %s class is %s, and the next one’s is %s', async (style, fall, winter) => {
    await open(style, WORK);
    const grade = number => {
      const { parts } = reportOn(number, app.madeSetup('grades')).report;
      return JSON.stringify(parts.find(({ key }) => key === 'course-grade'));
    };
    expect(grade(1)).toContain(fall);
    expect(grade(2)).toContain(winter);
  });

  it('its feedback pages have no piece after it', async () => {
    await open('proficiency', WORK);
    const { report } = reportOn(1, app.madeSetup('grades'));
    expect(report.feedback.pieces.map(({ id }) => id)).toEqual(['one', 'two']);
  });
});

describe('no number stands behind a proficiency word', () => {
  // On average 3.07. Five of them, so the count of a category's work is no level.
  const WORK = [
    ['one', 'Seed Lab', '2026-10-05', 3, 1],
    ['two', 'Root Lab', '2026-10-15', 2, -1],
    ['three', 'Leaf Lab', '2026-11-05', 4],
    ['four', 'Stem Lab', '2026-11-10', 3, 1],
    ['five', 'Bark Lab', '2026-11-12', 3],
  ];
  /** A level as a number: 3.33, 3+, 3 / 4, or 3 by itself. Not 75%, and not the day in "Oct 3". */
  const levelsIn = words =>
    words
      .split('\n')
      .filter(line => /\b[0-4]\.\d(?![\d.]*%)|\b[1-4] ?[+−]|\/ ?4\b|^\s*[1-4]\s*$|\(\s*[1-4]\s*\)/.test(line));
  const SHEET = {
    overall: true,
    feedback: true,
    criterionComments: true,
    codes: true,
    checks: true,
    description: true,
  };
  const sheetOf = () => {
    const sheets = app.readSheets(CLASS, 'one', ['ash'], 'preferred');
    return wordsOf(pageOf(createElement(app.SheetPaper, { sheets, size: 'full', text: 12, include: SHEET })));
  };

  it.each(['proficiency', 'both'])(
    'in a %s class: every kind of report, its feedback and a rubric sheet',
    async style => {
      await open(style, WORK);
      for (const { id } of app.SETUPS) {
        const { report, words } = reportOn(1, app.madeSetup(id));
        const { parts } = report;
        // Every part that shows a level is on this one.
        expect(parts.length).toBeGreaterThan(1);
        expect(words).toContain('Proficient');
        expect(levelsIn(words), id).toEqual([]);
      }
      expect(sheetOf()).toContain('Proficient +');
      expect(levelsIn(sheetOf())).toEqual([]);
    },
  );

  it('and the numbers are there to find in a Letter class, which prints them', async () => {
    await open('letter', WORK);
    expect(levelsIn(reportOn(1, app.madeSetup('grades')).words)).not.toEqual([]);
  });
});
