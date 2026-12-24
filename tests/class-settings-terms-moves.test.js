/**
 * Whose grades new reporting terms would change (data-api/saveTerms.ts, features/class-settings/model/askTerms.ts), asked
 * first, against what today's Save Terms then does to every grade, on classes fast-check makes up. Today's page asks
 * nothing: it saves (class-settings-parity.md, X20). FC_RUNS sets how many.
 */
import './setup.js';
import * as fc from 'fast-check';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { movesOfTerms, saveTerms } from '../data-api/saveTerms.ts';
import { askTerms } from '../features/class-settings/model/askTerms.ts';
import { askThenSave, gradesShown, madeUpClass, seedClass, TERMS } from './helpers/class-with-grades.js';

const RUNS = Number(process.env.FC_RUNS) || 150;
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

/** Today's page: every term taken out, these typed in, Save Terms. */
function saveToday(cid, terms) {
  CmTerms.reset();
  CmTerms.configure({ selectedCourse: () => cid, renderClassManager() {} });
  const press = (action, dataset = {}) => CmTerms.handleAction(action, { dataset });
  for (let i = 0; i < 6; i++) press('cmTermDelete', { idx: '0' });
  terms.forEach(({ name, starts, ends }, at) => {
    press('cmTermAdd');
    CmTerms.cmTermLive(at, 'label', name);
    CmTerms.cmTermLive(at, 'starts_on', starts);
    CmTerms.cmTermLive(at, 'ends_on', ends);
  });
  press('cmTermSave');
  expect(
    getReportingTerms(cid)
      .map(term => term.label)
      .sort(),
  ).toEqual(terms.map(({ name }) => name).sort());
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-10T20:00:00Z'), toFake: ['Date'] });
  reached.clear();
});
afterEach(() => vi.useRealTimers());

const letterOf = text => /(IE|F) \d/.exec(text)?.[1];
function note(made, typed, moves) {
  reached.add(typed);
  if (made.termInView && made.terms !== 'none') reached.add('a term in view');
  if (made.size > 1 && made.pieces.some(({ kind, marks }) => kind === 'quiz' && marks[1].part === null))
    reached.add('quiz answers waiting');
  if (!made.size) reached.add('an empty class');
  if (made.size === 1) reached.add('a class of one');
  if (!moves.length) reached.add('no grade moved');
  for (const { term, from, to } of moves) {
    reached.add(term ? 'a grade on a report' : 'the year so far');
    const [was, is] = [letterOf(from), letterOf(to)];
    if (was !== is && was && is) reached.add(`${was} to ${is}`);
  }
}

it(
  `names each grade that new terms change, on ${RUNS} made-up classes (X20)`,
  { timeout: 60000 + RUNS * 200 },
  async () => {
    const same = fc.asyncProperty(madeUpClass, fc.constantFrom(...Object.keys(TYPED)), async (made, typed) => {
      const terms = typedOf(TYPED[typed]);
      let question;
      const ask = cid => {
        question = askTerms([cid], terms);
        return movesOfTerms(cid, terms);
      };
      const { cid, moves } = askThenSave(made, ask, cid => saveToday(cid, terms));
      const { size } = new Set(moves.map(({ studentId }) => studentId));
      const says = size === 1 ? '1 student’s grade would change.' : `${size} students’ grades would change.`;
      expect(question?.words[0]).toBe(size ? says : undefined);
      // The new save leaves the same terms, and the same grades.
      const mine = `new-${cid}`;
      seedClass(mine, made);
      expect(await saveTerms(mine, terms, [])).toEqual({ saved: [mine], notSaved: [] });
      expect(getCourseConfig(mine)).toEqual(getCourseConfig(cid));
      expect(gradesShown(mine)).toEqual(gradesShown(cid));
      note(made, typed, moves);
    });
    await fc.assert(same, { numRuns: RUNS });
    const wanted = [
      ...Object.keys(TYPED),
      ...['a term in view', 'an empty class', 'a class of one', 'quiz answers waiting', 'no grade moved'],
      ...['a grade on a report', 'the year so far', 'IE to F', 'F to IE'],
    ];
    const unreached = () => wanted.filter(name => !reached.has(name));
    for (let more = 0; more < 10 && unreached().length; more++) await fc.assert(same, { numRuns: 100 });
    expect(unreached()).toEqual([]);
  },
);

/** Six students at 40%, in a Letter class whose terms are these. */
async function failing(cid, terms) {
  const [made] = await fc.sample(madeUpClass, { numRuns: 1, seed: 1 });
  const piece = { kind: 'points', isPair: false, tagIds: [], isDraft: false, category: 1, date: '2026-10-01' };
  const marks = Array.from({ length: 6 }, () => ({ level: null, mod: 0, ownTotal: null, part: 0.4, status: null }));
  const style = { gradingSystem: 'letter', gradeLevel: '10', roundPercent: true, size: 6, withdrawn: false };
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
  expect(askTerms(['ie'], over)?.words[0]).toBe('6 students’ grades would change.');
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
  expect(askTerms(['ended'], over)).toBeNull();
  const said = askTerms(['fails', 'ended'], over)?.words;
  expect(said).toHaveLength(2);
  expect(said?.[0]).toBe('Math 10: 6 students’ grades would change.');
  const loaded = isClassLoaded;
  isClassLoaded = () => false;
  const unread = askTerms(['ended'], over)?.words;
  isClassLoaded = loaded;
  expect(unread?.[0]).toBe('This class hasn’t loaded, so FullVision can’t say whose grades would change.');
});
