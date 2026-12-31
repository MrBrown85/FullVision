/**
 * Who can see what: a draft never goes home on paper. In a class that holds grades back, everything a printed report, its
 * feedback pages and a rubric handed out are made of has the returned grade and none of the draft: no level, comment, line,
 * Went Beyond note or tick. In every other class it has all of them at once. On the new layer the live site runs on. The old
 * computer app's rule, and the tests that held it (report-score-seam, reports-hold-drafts, report-surfaces-other-classes),
 * until Dec 29, 2026.
 *
 * The second half is a standing check on the source: no file a report is made from reads a mark but through the two that
 * leave drafts out, so a new one can't slip past.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'dune-class';
let door;
beforeAll(async () => {
  useDoor();
  door = {
    ...(await import('../data-api/reportCard.ts')),
    ...(await import('../data-api/reportFeedback.ts')),
    ...(await import('../data-api/reportRoster.ts')),
    ...(await import('../data-api/reportReady.ts')),
    ...(await import('../data-api/reportPrint.ts')),
    ...(await import('../data-api/rubricSheets.ts')),
    ...(await import('../data-api/returns.ts')),
    ...(await import('../data-api/printGrades.ts')),
    ...(await import('../data-api/studentFacts.ts')),
  };
});
beforeEach(() => vi.useFakeTimers({ now: new Date('2026-11-02T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

const HOLDS = { studentPage: true, returns: 'on_return' };
const things = [
  ['category', 'labs', { name: 'Labs', weight: 100 }],
  ['competency', 'plan', { name: 'Plan' }],
  ['rubric', 'sheet', { name: 'Lab Report', style: 'advanced' }],
  ['criterion', 'row', { rubric: 'sheet', name: 'Method', competencies: ['plan'] }],
  ['checkbox', 'box', { criterion: 'row', level: 4, label: 'ZZDRAFT box' }],
  ['checkbox', 'plain', { criterion: 'row', level: 2, label: 'Labels it' }],
  [
    'assessment',
    'lab',
    { title: 'Lab', assigned: '2026-10-05', category: 'labs', rubric: 'sheet', competencies: ['plan'] },
  ],
  ['assessment', 'quiz', { title: 'Quiz', assigned: '2026-10-12', category: 'labs', scoring: 'points', outOf: 40 }],
  ...studentNamed('ash', 'Ash', 'Lake'),
];
const at = work => ({ student: 'ash', work });
const lab = (sign, words) => [
  { ...at('lab'), part: 'level', criterion: 'row', put: { level: sign, sign: 0 } },
  { ...at('lab'), part: 'comment', put: `${words} comment` },
  { ...at('lab'), part: 'line', criterion: 'row', put: `${words} line` },
  { ...at('lab'), part: 'beyond', criterion: 'row', put: `${words} beyond` },
  { ...at('lab'), part: 'note', put: `${words} note` },
];
const quiz = points => ({ ...at('quiz'), part: 'score', put: { points, outOf: null } });

let parts;
/** Ash has the lab at Developing, given back in a class that holds grades. Then it changes to Extending, with other words and
    a tick, and the quiz gets its first score: both drafts. */
async function open(settings) {
  const terms = [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-12-18' }];
  const fields = { name: 'Science 8', grade: '8', gradingStyle: 'both', method: 'average', terms, ...settings };
  parts = await openOnDoor({ id: CLASS, fields, things, marks: lab(2, 'First') });
  if (settings === HOLDS) expect(door.returnGrades(CLASS, 'lab', ['ash'])).toBe(true);
  parts.marks.give(CLASS, [...lab(4, 'ZZDRAFT'), { ...at('lab'), part: 'tick', checkbox: 'box', put: true }, quiz(37)]);
}

/** Everything printed for Ash, by what it is. */
const printed = () => ({
  card: door.readReportCard(CLASS, 'ash', 1).card,
  feedback: door.readReportFeedback(CLASS, 'ash', 1),
  badges: door.readReportBadges(CLASS, 'ash', 1),
  roster: door.readReportRoster(CLASS, 1),
  sheet: door.readSheets(CLASS, 'lab', ['ash'], 'full'),
  score: door.readSheets(CLASS, 'quiz', ['ash'], 'full'),
  // What the report's own comment is written from.
  comment: door.studentRead(CLASS, 'ash', 1),
});
/** Which of them have any of the drafts' words, or the quiz's 37. A box is printed either way: only its tick is a mark. */
const showing = () =>
  Object.entries(printed()).flatMap(([name, all]) =>
    /ZZDRAFT (comment|line|beyond|note)|\b37\b/.test(JSON.stringify(all)) ? name : [],
  );
const DRAFTS_IN = ['card', 'feedback', 'sheet', 'score', 'comment'];

describe('a class that holds grades back', () => {
  beforeEach(() => open(HOLDS));

  it('prints the returned grade, and nothing of a draft', () => {
    expect(showing()).toEqual([]);
    const { card, feedback, sheet } = printed();
    expect(card.courseGrade).toBe('Developing · C- 50%');
    expect(card.work.map(({ id, score, isAssessed }) => [id, score, isAssessed])).toEqual([
      ['lab', 'Developing', true],
      ['quiz', '', false],
    ]);
    expect(feedback.pieces).toHaveLength(1);
    expect(feedback.pieces[0]).toMatchObject({ id: 'lab', comment: ['First comment'] });
    expect(sheet[0]).toMatchObject({
      feedback: 'First comment',
      rows: [{ given: 'Developing', comment: 'First line' }],
    });
    expect(JSON.stringify([feedback, sheet])).not.toMatch(/"isTicked":true|"isOn":true/);
  });

  it('says before printing how many are left out, and prints them once they are returned', () => {
    const left = door.draftsLeftOut(CLASS, 1, ['ash']);
    expect(left).toMatchObject({ count: 2 });
    expect(door.returnDrafts(CLASS, left)).toBe(true);
    expect(door.draftsLeftOut(CLASS, 1, ['ash'])).toBeNull();
    expect(showing()).toEqual(DRAFTS_IN);
  });

  it('has no grades to print before any is returned', async () => {
    parts = await openOnDoor({ id: CLASS, fields: { name: 'Science 8', ...HOLDS }, things, marks: lab(2, 'First') });
    expect(door.readHasGrades(CLASS)).toBe(false);
    door.returnGrades(CLASS, 'lab', ['ash']);
    expect(door.readHasGrades(CLASS)).toBe(true);
  });

  it('keeps the draft on the teacher’s own Print Grades', () => {
    expect(JSON.stringify(door.readPrintedClass(CLASS, 'points', 'year'))).toMatch(/\b37\b/);
  });
});

it.each([
  ['As Soon As I Save', { studentPage: true, returns: 'on_save' }],
  ['no choice made', { studentPage: true, returns: null }],
  ['When I Return Them, with its Student Page off', { studentPage: false, returns: 'on_return' }],
  ['neither', {}],
])('a class with %s prints every grade at once', async (_, settings) => {
  await open(settings);
  expect(showing()).toEqual(DRAFTS_IN);
  expect(printed().card.work[0]).toMatchObject({ id: 'lab', score: 'Extending' });
  expect(door.draftsLeftOut(CLASS, 1, ['ash'])).toBeNull();
});

describe('the files a report is made from', () => {
  const MADE_FROM =
    /^(report.*|rubricSheets|rubricPrints|printable|sheetMarks|sheetRubric|comment(Facts|Source)|studentFacts)\.ts$/;
  /** Every way data-api/ has to a mark or a grade. */
  const READS = /\b(classGrades|markOn|readMark|readGrade|readCell|givenNow)\(|\.marks\b|\bchanges\.(read|readOver)\(/;
  /** The reads that are left, each of returned grades where the class holds them, or of no student's mark. */
  const LEFT = {
    'reportGrades.ts': [
      "classGrades(classId, termOf(classId, report)?.ends || null, holdsGrades(classId) ? 'returned' : 'all')",
    ],
    'reportReady.ts': ["classGrades(classId, null, holdsGrades(classId) ? 'returned' : 'all')"],
    'sheetMarks.ts': [
      'holdsGrades(cell.classId) ? (markOn(cell).returned.given ?? []).filter(isShownOn(cell)) : givenNow(cell)',
      "classGrades(classId, null, holdsGrades(classId) ? 'returned' : 'all')",
    ],
    // How the class words a level.
    'commentFacts.ts': ['const grades = classGrades(classId);\n  return grades ? textOfLevel(grades.of, level)'],
    'commentSource.ts': [
      'const grades = classGrades(toClassId(cid));\n    return grades ? levelText(grades.of, value)',
    ],
    // All marks only on the teacher's own page, which asks for no report; and the day a student joined.
    'studentFacts.ts': [
      "isAllMarks ? text(markOn(cell).parts['note/']?.put) : noteReturned(cell)",
      'layer().changes.read(classId, `student/${student}`)',
      'report === null ? classGrades(classId) : reportGrades(classId, report)',
    ],
  };
  const files = readdirSync('door').filter(name => MADE_FROM.test(name));
  const codeIn = path => readFileSync(path, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '');

  it.each(files)('data-api/%s reads no mark that could be a draft', name => {
    const left = LEFT[name] ?? [];
    let code = codeIn(`data-api/${name}`);
    for (const read of left) {
      expect(code).toContain(read);
      code = code.replace(read, '');
    }
    expect(code.split('\n').filter(line => READS.test(line))).toEqual([]);
  });

  it('the pages ask those files, and no other that reads marks', () => {
    const pages = ['print-reports', 'rubric-print'].flatMap(feature =>
      ['model', 'web'].flatMap(part =>
        readdirSync(`features/${feature}/${part}`).map(name => `features/${feature}/${part}/${name}`),
      ),
    );
    const asked = pages
      .filter(path => /\.tsx?$/.test(path))
      .flatMap(path =>
        [...codeIn(path).matchAll(/^import (?!type).*'(?:\.\.\/)+data-api\/(\w+)\.ts'/gm)].map(([, name]) => name),
      );
    const reading = [...new Set(asked)].filter(name => {
      const file = `${name}.ts`;
      return !MADE_FROM.test(file) && readdirSync('door').includes(file) && READS.test(codeIn(`data-api/${file}`));
    });
    // Whether the class has a Student Page, the school's name for a heading, and the students by last name. And of `returns`,
    // which students' grades are drafts, or have a Return on its way: names and yes or no, never a grade.
    expect(reading.sort()).toEqual(['classAssignments', 'printGrades', 'returns', 'students']);
    const ofReturns = pages
      .filter(path => /\.tsx?$/.test(path))
      .flatMap(path => [
        ...codeIn(path).matchAll(/^import (?!type)\{([^}]*)\} from '(?:\.\.\/)+data-api\/returns\.ts'/gm),
      ])
      .flatMap(([, names]) => names.split(',').map(name => name.trim()));
    expect([...new Set(ofReturns)].sort()).toEqual(['hasDraft', 'isReturnOnItsWay', 'readUnconfirmed']);
    const orders = pages
      .filter(path => /\.tsx?$/.test(path))
      .flatMap(path => [...codeIn(path).matchAll(/readStudents\(([^)]*)\)/g)]);
    expect(orders.length).toBeGreaterThan(0);
    for (const [, order] of orders) expect(order).toMatch(/'(last|first)Name'$/);
  });
});
