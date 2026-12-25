/**
 * What a comment to a family never says, Generate pressed on the new Write Comments over real made-up classes
 * (tests/helpers/comment-engine-classes.js). What is expected is Colin's rule as docs/plans/reporting-parity.md has it,
 * never what the engine wrote.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { loadCommentEngine, readEngineState } from '../data-api/commentEngine.ts';
import { generate, setAttendance } from '../features/reporting/model/act.ts';
import { chooseBasis } from '../features/reporting/model/basis.ts';
import { readBank } from '../features/reporting/model/bank.ts';
import { boxView } from '../features/reporting/model/boxes.ts';
import { readDesk } from '../features/reporting/model/desk.ts';
import { habitsIn, habitSwitch } from '../features/reporting/model/habits.ts';
import { sheetOf } from '../features/reporting/model/lines.ts';
import { dropClasses, seedClasses, TODAY } from './helpers/comment-engine-classes.js';

const [LETTER, BOTH] = ['engine-letter', 'engine-both'];
const wasToday = globalThis.courseToday;

let withoutSets = '';
beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T19:00:00Z`), toFake: ['Date'] });
  const sets = window.BANK_SETS;
  window.BANK_SETS = null;
  await loadCommentEngine();
  withoutSets = readEngineState();
  window.BANK_SETS = sets;
  await loadCommentEngine();
});
beforeEach(() => {
  localStorage.clear();
  seedClasses();
  noteChoice();
});
afterAll(() => {
  dropClasses();
  vi.useRealTimers();
  globalThis.courseToday = wasToday;
});

const at = (classId, who) => ({ classId, studentId: `${classId}-${who}`, report: 2 });
const changed = () => {
  clearProfCache();
  noteChoice();
};
/** The comment's sentences after each of these many presses. */
const pressed = (place, times) =>
  Array.from({ length: times }, () => {
    generate(readDesk(place));
    return readDesk(place).rows;
  });
const textOf = rows => rows.map(({ text }) => text).join(' ');
const marksOf = ({ classId, studentId }) => _cache.scores[classId][studentId];
/** All of a student's marks: `level` for each piece, given its place and its skill. */
const setMarks = (place, level) => {
  for (const mark of marksOf(place)) {
    const i = Number(mark.assessmentId.slice(1));
    mark.score = level(i, mark.tagId) * (_cache.assessments[place.classId][i].scoreMode === 'points' ? 5 : 1);
  }
  changed();
};

// The six topics of K56, a skill of the BC curriculum for each, and words only a sentence about it would hold.
const TOPICS = [
  ['safety', 'bc.phe10.cc.14', /unsafe|abus|exploit|warning sign/i],
  ['bullying', 'bc.phe10.cc.15', /bully|discriminat|stereotyp|targeted/i],
  ['substance use', 'bc.phe10.cc.19', /substance/i],
  ['identity', 'bc.phe10.cc.21', /identity|see themselves|present themselves/i],
  [
    'change in adolescence',
    'bc.phe10.cc.20',
    /managing|social changes|physical changes|adolescen|strategy that suits|strategy is working/i,
  ],
  ['mental well-being', 'bc.phe10.cc.18', /well-being|stress|why a strategy works/i],
];
for (const [topic, id, words] of TOPICS)
  it(`never says ${topic} by itself, as the strongest skill, the best piece’s or the lowest; the teacher may (K56 L48)`, () => {
    const place = at(BOTH, 'Noor');
    _cache.learningMaps[BOTH].sections[1].tags[0].bank_id = id;
    // Every way the skill is worded inside a sentence.
    const { phrase, steps } = CommentBank.setEntry(id);
    const phrases = [phrase, ...Object.values(steps)];
    for (const [own, others] of [
      [4, 2],
      [2, 4],
    ]) {
      setMarks(place, (_, tag) => (tag === 't1' ? own : others));
      for (const rows of pressed(place, 6)) {
        expect(rows.length).toBeGreaterThan(3);
        const text = textOf(rows);
        expect(text).not.toMatch(words);
        expect(phrases.filter(phrase => text.includes(phrase))).toEqual([]);
        expect(rows.filter(row => row.id.startsWith('set:sec1:'))).toEqual([]);
      }
    }
    const offered = ['strengths', 'nextStep'].flatMap(part =>
      readBank(readDesk(place), { part, isAll: true, search: '' }, '')
        .cases.flatMap(({ lines }) => lines)
        .filter(({ id: own }) => own.startsWith('set:sec1:')),
    );
    expect(offered.length).toBeGreaterThan(0);
    expect(offered.filter(({ id: own }) => own.endsWith(':h'))).toEqual([]); // the help-at-home one
  });

it('nothing can be drafted without the wording that says which topics are sensitive (K56)', () => {
  expect([withoutSets, readEngineState()]).toEqual(['failed', 'here']);
});

it('offers “close to” only on six dated pieces (K40)', () => {
  const place = at(LETTER, 'Noor');
  // Every piece 85 of 100: a B, one below an A.
  _cache.assessments[LETTER].forEach(piece => Object.assign(piece, { scoreMode: 'points', maxPoints: 100 }));
  marksOf(place).forEach(mark => (mark.score = 85));
  changed();
  const box = () => boxView(sheetOf(readDesk(place)), 'grade');
  expect(box().head).toBe('B · 85%');
  expect(box().facts.map(({ name }) => name)).toContain('Close to an A');
  _cache.assessments[LETTER].slice(5).forEach(piece => (piece.date = ''));
  changed();
  expect(box().head).toBe('B · 85%');
  expect(box().facts.map(({ name }) => name)).not.toContain('Close to an A');
});

it('is silent about marks that fell (K42)', () => {
  const place = at(LETTER, 'Noor');
  // Down within the term and since the last report, with one skill that stays strong enough to praise.
  setMarks(place, (i, tag) => (tag === 't1' || i < 8 ? 4 : 2));
  const tells =
    /\b(fell|fall|fallen|drop|dropped|declin\w*|slip\w*|decreas\w*|lower|worse|down|since the last report|improved|rose|risen|grew|grown|stronger|climb\w*|used to)\b/i;
  for (const rows of pressed(place, 8)) {
    expect(rows.length).toBeGreaterThan(3);
    expect(textOf(rows)).not.toMatch(tells);
  }
  // Nor is any sentence that says so offered as true of her: Generate takes only those.
  const fitting = ['grade', 'bestPiece', 'strengths', 'nextStep'].flatMap(part =>
    readBank(readDesk(place), { part, isAll: false, search: '' }, '').cases.flatMap(({ lines }) => lines),
  );
  expect(fitting.length).toBeGreaterThan(20);
  expect(fitting.map(({ text }) => text).filter(text => tells.test(text))).toEqual([]);
});

it('with no skill to work from, the next step is the subject’s own and rests on nothing of the student’s (K49)', () => {
  const place = at(LETTER, 'Noor');
  COURSES[LETTER].name = 'Pre-Calculus 12';
  _cache.learningMaps[LETTER].sections = [];
  _cache.assessments[LETTER].forEach(piece => (piece.tagIds = []));
  changed();
  const steps = pressed(place, 8).map(rows => rows.find(({ step }) => step === 'nextStep'));
  expect(steps.flatMap(({ rests }) => rests.factKeys)).toEqual([]);
  expect(steps.every(({ text }) => /\bstep of a solution\b/.test(text))).toBe(true);
  expect(steps.map(({ text }) => text)).toContain(
    'A next step is to show each step of a solution and check the answer.',
  );
});

it('leaves out a rated habit that doesn’t fit, and says nothing of it (K52)', () => {
  const place = at(LETTER, 'Noor');
  const all = Object.fromEntries(['completes', 'ready', 'others', 'part', 'feedback', 'devices'].map(key => [key, 4]));
  upsertTermRating(LETTER, place.studentId, 'term-2', { habits: all });
  noteChoice();
  expect(generate(readDesk(place))).toBeNull();
  const desk = readDesk(place);
  const named = desk.rows.map(habitsIn);
  expect(Math.max(...named.map(({ length }) => length))).toBe(3);
  const out = Object.keys(all).filter(key => !named.flat().includes(key));
  expect(out.length).toBeGreaterThan(0);
  for (const key of out) expect(habitSwitch(desk, key)).toMatchObject({ isOn: false, isLocked: false });
});

it('an IE comment names three Consistently habits at most, and none of what IE leaves out (N41)', () => {
  const place = at(LETTER, 'Maya');
  const habits = { completes: 4, ready: 4, others: 4, part: 4, feedback: 2, devices: 3 };
  upsertTermRating(LETTER, place.studentId, 'term-2', { habits });
  _cache.statuses[LETTER][`${place.studentId}:a1`] = 'NS';
  _cache.statuses[LETTER][`${place.studentId}:a3`] = 'LATE';
  setAttendance(place, { absences: 9, lates: 4 });
  changed();
  for (const rows of pressed(place, 6)) {
    expect(rows.some(({ step }) => step === 'iePlan')).toBe(true);
    const named = rows.flatMap(habitsIn);
    expect(named.length).toBeGreaterThan(0);
    expect(named.length).toBeLessThanOrEqual(3);
    expect(named.every(key => habits[key] === 4)).toBe(true);
    const left = ['attendance', 'lateWork', 'nextStep', 'goWords', 'home'];
    expect(rows.filter(({ step }) => left.includes(step))).toEqual([]);
    expect(textOf(rows)).not.toMatch(/\bnine\b|absent|away for|late work is/i);
  }
});

it('an IE comment’s problem is missing work, then no marks, then few marks, then a mark under 50% (N42)', () => {
  const place = at(LETTER, 'Maya');
  const { studentId } = place;
  const marks = marksOf(place);
  const says = () => textOf(pressed(place, 1)[0].filter(({ step }) => step === 'ieProblem'));
  const all = _cache.assessments[LETTER].map(({ id, date }, i) => ({
    assessmentId: id,
    tagId: `t${i % 4}`,
    score: 1,
    date,
    type: 'summative',
  }));
  // Missing work and one low mark: all four are true but no marks.
  marks.splice(0, marks.length, all[0]);
  _cache.statuses[LETTER][`${studentId}:a1`] = 'NS';
  changed();
  const said = [says()];
  delete _cache.statuses[LETTER][`${studentId}:a1`];
  marks.splice(0, marks.length);
  changed();
  said.push(says());
  marks.push(all[0]);
  changed();
  said.push(says());
  marks.splice(0, marks.length, ...all);
  changed();
  said.push(says());
  expect(said[0]).toMatch(/not handed in/);
  expect(said[1]).toMatch(/no marks yet|none has a mark|not yet have a mark/);
  expect(said[2]).toMatch(/\b(one|1) of the 12\b/);
  expect(said[3]).toMatch(/below 50%/);
});

it('says “the work she has submitted” only when a fifth of the work or more is missing (K58)', () => {
  const place = at(LETTER, 'Noor');
  setMarks(place, (_, tag) => (tag === 't1' ? 4 : 3));
  const isTold = missing => {
    _cache.statuses[LETTER] = Object.fromEntries(missing.map(i => [`${place.studentId}:a${i}`, 'NS']));
    changed();
    const { cases } = readBank(readDesk(place), { part: 'strengths', isAll: false, search: 'she has submitted' }, '');
    return cases.length > 0;
  };
  // Of twelve pieces.
  expect([[0], [0, 2], [0, 2, 3]].map(isTold)).toEqual([false, false, true]);
  // One of five is a fifth, and is still only one.
  _cache.assessments[LETTER] = _cache.assessments[LETTER].filter((_, i) => [0, 1, 4, 5, 9].includes(i));
  _cache.scores[LETTER][place.studentId] = marksOf(place).filter(({ assessmentId }) =>
    ['a0', 'a1', 'a4', 'a5', 'a9'].includes(assessmentId),
  );
  expect(isTold([0])).toBe(false);
});

it('never names a designation: a student with ELL or an IEP reads as any other (K4)', () => {
  for (const who of ['Ines', 'Theo']) {
    const place = at(LETTER, who);
    chooseBasis(readDesk(place), 'grade');
    for (const rows of pressed(place, 6)) {
      expect(rows.length).toBeGreaterThan(3);
      expect(textOf(rows)).not.toMatch(/\bELL\b|\bIEP\b|designat|English language|learning support/i);
    }
  }
});
