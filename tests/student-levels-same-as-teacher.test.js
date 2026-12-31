/**
 * A grade: of the marks a student has been given, their own page (My Learning), Preview as a Student and the students'
 * iPhone app say what their teacher's screens and report say, in every grading style: each competency's level, the
 * overall, the letter and %, each category and each piece of work. FC_RUNS sets how many made-up classes, FC_SEED which.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { movedTo, sampleOf } from '../layer/demo/sample.ts';
import { pageReply } from '../layer/student-page/page.ts';
import { openFor } from '../data-api/parts.ts';
import { noteChoice } from '../data-api/changes.ts';
import { replies } from '../data-api/previewReplies.ts';
import { previewFrom } from '../shared/preview-replies.ts';
import { previewSource } from '../shared/preview-source.ts';
import { CID, dice, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import { answered, heldOf, openClass, shownOn, teachers } from './helpers/student-beside-teacher.js';
import { packedMath } from './helpers/student-math.js';
import { pageResults } from '../supabase/functions/student-submit/results.ts';

const RUNS = Number(process.env.FC_RUNS || 100);
const SEED = Number(process.env.FC_SEED || 20261229);
const NOW = `${TODAY}T12:00:00-08:00`;
const STYLES = ['proficiency', 'letter', 'both'];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
});
afterEach(() => vi.useRealTimers());

/** Demo Mode's class with everything in it returned, in one grading style. */
function demoReturned(style) {
  const { id, ...file } = movedTo(JSON.parse(readFileSync('data-api/sampleClass.json', 'utf8')), Date.parse(NOW));
  const { things, marks } = sampleOf(file);
  return [
    id,
    {
      things: things.map(row =>
        row.thing === 'class' ? { ...row, fields: { ...row.fields, gradingStyle: style } } : row,
      ),
      marks: marks.map(mark => ({
        ...mark,
        returned: { given: mark.parts.filter(({ part }) => part !== 'status'), returnedAt: '2026-12-12T20:00:00.000Z' },
      })),
    },
  ];
}

it.each(STYLES)('Preview as a Student has what the teacher has, for all of Demo’s class: %s', async style => {
  const [id, held] = demoReturned(style);
  const parts = await openClass(id, held);
  openFor({ ...parts, classes: { read: () => [], refresh: async () => {} } });
  noteChoice();
  previewFrom(replies);
  const everyone = parts.students.list(id);
  expect(everyone.length).toBeGreaterThan(20);
  for (const { id: student } of everyone) {
    const { view } = previewSource().built(id, student, { learning: true });
    expect(shownOn(view), student).toEqual(teachers(parts, id, student, view));
  }
});

const returned = (...given) => ({ parts: {}, returned: { given } });
const work = (id, scoring, competencies, outOf = null) => ({
  ...{ id, scoring, competencies, outOf, made: 1, date: '2026-12-01', isDraft: false, dropped: 0, factor: 1 },
  ...{ category: null, rubric: null },
});

/* Worked by hand. 15 of 20 is 75%, which the usual scale calls Proficient (73% and up); Complete is all of it, so Extending,
   and Incomplete none, so Emerging. Colin, 2026-12-26: a score counts for every competency the work is about. */
it('a score or a Complete counts for every competency its work is about', async () => {
  const ids = ['t1', 't2', 't3', 't4', 't5', 't6', 't7'];
  const { settings } = oddClass(dice(1));
  const plain = {
    style: 'proficiency',
    method: 'average',
    recentLimit: null,
    foldersAsOne: false,
    coursesEqual: false,
  };
  const held = heldOf(CID, ['s1'], {
    settings: {
      ...{ ...settings, ...plain, categories: [] },
      competencies: ids.map(id => ({ id, folder: null, course: 'c1' })),
    },
    pieces: [
      work('quiz', 'points', ['t1', 't2'], 20),
      work('journal', 'complete', ['t3', 't4']),
      work('homework', 'complete', ['t5', 't6']),
      work('essay', 'levels', ['t7']),
    ],
    marks: {
      's1/quiz': returned({ part: 'score', put: { points: 15 } }),
      's1/journal': returned({ part: 'score', put: { complete: true } }),
      's1/homework': returned({ part: 'score', put: { complete: false } }),
      // One level for the whole essay, from before it was about a competency.
      's1/essay': returned({ part: 'level', put: { level: 2, sign: 0 } }),
    },
    ...{ scale: undefined, set: {} },
  });
  const { competencies, overall } = shownOn(
    answered(await packedMath({ now: NOW }), await openClass(CID, held), CID, 's1'),
  );
  expect(ids.map(id => competencies[id].text)).toEqual([
    ...['Proficient', 'Proficient', 'Extending', 'Extending', 'Emerging', 'Emerging', ''],
  ]);
  // (3 + 3 + 4 + 4 + 1 + 1) ÷ 6 is 2.7.
  expect(overall.text).toBe('Proficient');
});

/* What the page is not sent, so cannot follow: work marked Missing hides the score under it, and with it a total of the
   student's own. The teacher's % counts that work as 0 of the student's total and the page's as 0 of the piece's. */
function withoutTotalsUnderMissing(odd) {
  for (const { parts, returned } of Object.values(odd.marks))
    if (parts['status/']?.put === 'missing')
      for (const { part, put } of returned.given ?? []) if (part === 'score') put.outOf = null;
  return odd;
}

/** Pair work, work a student was left out of, and now and then a course that is over. */
function grouped(d, odd) {
  const pair = { way: 'group', groupWork: 'group', groups: [['s1', 's2']] };
  const more = () => ({ ...(d.chance(30) && pair), ...(d.chance(15) && { leftOut: ['s3'] }) });
  if (d.chance(25)) odd.settings.terms = [{ number: 1, starts: '2026-09-02', ends: '2026-12-11' }];
  return Object.fromEntries(odd.pieces.map(({ id }) => [id, more()]));
}

it('the page has what the teacher has, whatever a class has been given', async () => {
  const [math, d] = [await packedMath({ now: NOW }), dice(SEED)];
  for (let run = 0; run < RUNS; run++) {
    const odd = withoutTotalsUnderMissing(oddClass(d, 5));
    const parts = await openClass(CID, heldOf(CID, STUDENTS, odd, { teams: grouped(d, odd) }));
    for (const student of STUDENTS) {
      const page = answered(math, parts, CID, student);
      expect(shownOn(page), JSON.stringify({ run, student })).toEqual(teachers(parts, CID, student, page));
    }
  }
});

/** The same class with nothing in it that hasn't been returned. */
const withoutDrafts = odd => ({
  ...odd,
  marks: Object.fromEntries(
    Object.entries(odd.marks).map(([key, mark]) => {
      const status = mark.parts['status/'];
      return [key, { ...mark, parts: status ? { 'status/': status } : {} }];
    }),
  ),
});

it('who can see what: a grade not returned changes nothing, and with My Learning off no level is worked out', async () => {
  const [math, d] = [await packedMath({ now: NOW }), dice(SEED + 1)];
  for (let run = 0; run < RUNS / 4; run++) {
    const odd = oddClass(d, 5);
    const [own, bare] = await Promise.all(
      [odd, withoutDrafts(odd)].map(each => openClass(CID, heldOf(CID, STUDENTS, each, { hidden: ['s3'] }))),
    );
    for (const student of STUDENTS) {
      const [page, without] = [own, bare].map(parts => pageResults(math, pageReply(parts, { classId: CID, student })));
      expect(page, JSON.stringify({ run, student })).toEqual(without);
      expect(page.learning === null).toBe(student === 's3');
    }
  }
});
