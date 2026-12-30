/**
 * Whose grades new reporting terms would change (data-api/saveTerms.ts, features/class-settings/model/askTerms.ts), asked
 * first, against what today's Save Terms then does to every grade, on classes fast-check makes up. Today's page asks
 * nothing: it saves (class-settings-parity.md, X20). FC_RUNS sets how many.
 */
import './setup.js';
import * as fc from 'fast-check';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { movesOfTerms, planTerms, saveTerms } from '../data-api/saveTerms.ts';
import { askTerms } from '../features/class-settings/model/askTerms.ts';
import { gradesShown, madeUpClass, seedClass, TERMS } from './helpers/class-with-grades.js';

const reached = new Set();

/** What the teacher types. Term 1 ends on or between the dates of the made-up work. */
const TYPED = {
  ...TERMS,
  'last term ended': [['All Year', '2026-09-08', '2026-12-09']],
  'last term ends today': [['All Year', '2026-09-08', '2026-12-10']],
  'last term ends tomorrow': [['All Year', '2026-09-08', '2026-12-11']],
  'three terms': [
    ['Fall', '2026-09-08', '2026-10-01'],
    ['Winter', '2026-12-01', '2027-02-28'],
    ['Spring', '2027-03-01', '2027-06-30'],
  ],
  'out of order': [
    ['Late', '2026-11-16', '2027-06-30'],
    ['Early', '2026-09-08', '2026-11-15'],
  ],
};
const typedOf = rows => rows.map(([name, starts, ends]) => ({ number: null, name, starts, ends }));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-10T20:00:00Z'), toFake: ['Date'] });
  reached.clear();
});
afterEach(() => vi.useRealTimers());

const letterOf = text => /(IE|F) \d/.exec(text)?.[1];

/** Six students at 40%, in a Letter class whose terms are these. */
async function failing(cid, terms) {
  const [made] = await fc.sample(madeUpClass, { numRuns: 1, seed: 1 });
  const piece = { kind: 'points', isPair: false, tagIds: [], isDraft: false, category: 1, date: '2026-10-01' };
  const marks = Array.from({ length: 6 }, () => ({ level: null, mod: 0, ownTotal: null, part: 0.4, status: null }));
  const plain = { scale: null, returns: 'page off', timezone: 'America/Vancouver' };
  const style = { ...plain, gradingSystem: 'letter', gradeLevel: '10', roundPercent: true, size: 6, withdrawn: false };
  const nothing = { bases: marks.map(() => null), overrides: marks.map(() => null), termInView: null };
  seedClass(cid, { ...made, ...style, ...nothing, terms, pieces: [{ ...piece, marks }] });
}

it('turns IE into F when the last term has ended, asks first, and changes nothing if the answer is no', async () => {
  await failing('ie', 'under way');
  const [grades, stored] = [gradesShown('ie'), JSON.stringify(getCourseConfig('ie'))];
  expect(grades['null s0']).toMatch(/^IE /);
  const over = typedOf(TYPED['last term ended']);
  expect(movesOfTerms('ie', over).find(({ term }) => term === null)).toMatchObject({
    from: expect.stringMatching(/^IE /),
    to: expect.stringMatching(/^F /),
  });
  expect(askTerms(await planTerms('ie', over, []))?.words[0]).toBe('6 students’ grades would change.');
  // No: nothing more is called.
  expect(gradesShown('ie')).toEqual(grades);
  expect(JSON.stringify(getCourseConfig('ie'))).toBe(stored);
  // The course is over on its last day, not before it.
  const ofTheYear = typed => movesOfTerms('ie', typedOf(TYPED[typed])).filter(({ term }) => term === null);
  expect(ofTheYear('last term ends today').map(({ to }) => letterOf(to))).toEqual(Array(6).fill('F'));
  expect(ofTheYear('last term ends tomorrow')).toEqual([]);
});

it('says each class’s own count, leaves out one where none would change, and says when it can’t tell', async () => {
  await failing('fails', 'under way');
  await failing('ended', 'over');
  COURSES.fails.name = 'Math 10';
  COURSES.ended.name = 'Math 11';
  const over = typedOf(TYPED.over);
  const planOf = moves => ({
    terms: over,
    classes: Object.entries(moves).map(([classId, m]) => ({ classId, moves: m })),
  });
  const [fails, ended] = ['fails', 'ended'].map(id => movesOfTerms(id, over));
  expect(askTerms(planOf({ ended }))).toBeNull();
  const said = askTerms(planOf({ fails, ended }))?.words;
  expect(said).toHaveLength(2);
  expect(said?.[0]).toBe('Math 10: 6 students’ grades would change.');
  const loaded = isClassLoaded;
  isClassLoaded = () => false;
  const unread = movesOfTerms('ended', over);
  isClassLoaded = loaded;
  expect(unread).toBeNull();
  const cannotSay = 'This class hasn’t loaded, so FullVision can’t say whose grades would change.';
  expect(askTerms(planOf({ ended: unread }))?.words[0]).toBe(cannotSay);
});

it('can’t tell, and saves nothing, while the class’s settings aren’t in memory', async () => {
  await failing('bare', 'under way');
  const over = typedOf(TYPED.over);
  const plan = { terms: over, classes: [{ classId: 'bare', moves: movesOfTerms('bare', over) }] };
  expect(plan.classes[0].moves.length).toBeGreaterThan(0);
  const settings = _cache.courseConfigs.bare;
  delete _cache.courseConfigs.bare;
  expect(movesOfTerms('bare', over)).toBeNull();
  expect(saveTerms(plan)).toEqual({ saved: [], notSaved: [{ classId: 'bare', why: 'not loaded' }], askAgain: null });
  expect(_cache.courseConfigs.bare).toBeUndefined();
  _cache.courseConfigs.bare = settings;
});
