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
import {
  asked,
  askThenSave,
  differing,
  gradesShown,
  madeUpClass,
  seedClass,
  TERMS,
} from './helpers/class-with-grades.js';

const RUNS = Number(process.env.FC_RUNS) || 150;
const LONG = { timeout: 60000 + RUNS * 400 };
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

/** Today's page: every term taken out, these typed in, the other classes pressed, Save Terms. */
async function saveToday(cid, terms, also = []) {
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
  for (const other of also) press('cmTermAlso', { cid: other });
  await CmTerms.cmTermSave();
  const names = terms.map(({ name }) => name).sort();
  for (const id of [cid, ...also])
    expect(
      getReportingTerms(id)
        .map(term => term.label)
        .sort(),
    ).toEqual(names);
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
  if (made.scale) reached.add('a custom scale');
  if (made.pieces.length && made.size) reached.add('grades ' + made.returns);
  if (made.timezone !== 'America/Vancouver') reached.add('another time zone');
  if (made.terms === 'Semester 2') reached.add('from terms 3 and 4');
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

it(`names each grade that new terms change, on ${RUNS} made-up classes (X20)`, LONG, async () => {
  const same = fc.asyncProperty(madeUpClass, fc.constantFrom(...Object.keys(TYPED)), async (made, typed) => {
    const terms = typedOf(TYPED[typed]);
    let question;
    const ask = async cid => {
      const plan = await planTerms(cid, terms, []);
      question = askTerms(plan);
      return plan.classes[0].moves;
    };
    const { cid, moves } = await askThenSave(made, ask, cid => saveToday(cid, terms));
    const { size } = new Set(moves.map(({ studentId }) => studentId));
    const says = size === 1 ? '1 student’s grade would change.' : `${size} students’ grades would change.`;
    expect(question?.words[0]).toBe(size ? says : undefined);
    // The new save leaves the same terms, and the same grades.
    const mine = `new-${cid}`;
    seedClass(mine, made);
    expect(saveTerms(await planTerms(mine, terms, []))).toEqual({ saved: [mine], notSaved: [], askAgain: null });
    expect(getCourseConfig(mine)).toEqual(getCourseConfig(cid));
    expect(gradesShown(mine)).toEqual(gradesShown(cid));
    note(made, typed, moves);
  });
  await fc.assert(same, { numRuns: RUNS });
  const wanted = [
    ...Object.keys(TYPED),
    ...['a term in view', 'an empty class', 'a class of one', 'quiz answers waiting', 'no grade moved'],
    ...['a custom scale', 'grades held', 'grades returned', 'another time zone', 'from terms 3 and 4'],
    ...['a grade on a report', 'the year so far', 'IE to F', 'F to IE'],
  ];
  const unreached = () => wanted.filter(name => !reached.has(name));
  for (let more = 0; more < 10 && unreached().length; more++) await fc.assert(same, { numRuns: 100 });
  expect(unreached()).toEqual([]);
});

it(`does as today for two or three classes in one save, on ${RUNS} made-up saves (X16)`, LONG, async () => {
  const load = initData;
  initData = async () => {}; // these are only in memory. tests/class-settings-save-terms.test.js has the loading
  const several = fc.array(madeUpClass, { minLength: 2, maxLength: 3 });
  let saves = 0;
  const typing = fc.constantFrom(...Object.keys(TYPED));
  const check = async (made, typed) => {
    const run = (saves += 1);
    const terms = typedOf(TYPED[typed]);
    const seeded = who => made.map((each, i) => (seedClass(`${who}${run}-${i}`, each), `${who}${run}-${i}`));
    const [todays, mine] = [seeded('today'), seeded('mine')];
    const before = mine.map(gradesShown);
    const plan = await planTerms(mine[0], terms, mine.slice(1));
    expect(mine.map(gradesShown), 'reading and asking change nothing').toEqual(before);
    expect(saveTerms(plan)).toEqual({ saved: mine, notSaved: [], askAgain: null });
    await saveToday(todays[0], terms, todays.slice(1));
    expect(mine.map(getCourseConfig)).toEqual(todays.map(getCourseConfig));
    expect(mine.map(gradesShown)).toEqual(todays.map(gradesShown));
    // What was asked is what happened, class by class.
    const students = plan.classes.map(({ moves }) => new Set(moves.map(({ studentId }) => studentId)).size);
    const moved = before.map((was, i) => differing(was, gradesShown(mine[i])));
    expect(plan.classes.map(({ moves }) => asked(moves))).toEqual(moved);
    const counts = (askTerms(plan)?.words ?? []).slice(0, -1).map(line => Number(/: (\d+) student/.exec(line)[1]));
    expect(counts).toEqual(students.filter(Boolean));
    if (students.every(Boolean)) reached.add(`grades moving in each of ${made.length}`);
    if (students.some(Boolean) && !students.every(Boolean)) reached.add('grades moving in some');
  };
  const same = fc.asyncProperty(several, typing, check);
  // Three classes that all move is rare by chance (about one save in 600): three of the same class move together.
  const alike = fc.asyncProperty(
    madeUpClass.map(one => [one, one, one]),
    typing,
    check,
  );
  const wanted = ['grades moving in each of 2', 'grades moving in each of 3', 'grades moving in some'];
  try {
    await fc.assert(same, { numRuns: RUNS });
    const unreached = () => wanted.filter(name => !reached.has(name));
    // Three of the same class reach their case in the first save whose grades move, so a few saves a round are
    // enough. A hundred a round nearly doubled this test and ran it past its time on a slow machine (Dec 24).
    for (let more = 0; more < 10 && unreached().length; more++) {
      const isThreeLeft = !reached.has(wanted[1]);
      await fc.assert(isThreeLeft ? alike : same, { numRuns: isThreeLeft ? 20 : 100 });
    }
    expect(unreached()).toEqual([]);
  } finally {
    initData = load;
  }
});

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
