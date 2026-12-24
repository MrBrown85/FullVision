/**
 * Whose grades a change in Class Settings would move (data-api/gradeMoves.ts), asked first, against what today's page's
 * own save then does to every grade, on classes fast-check makes up. FC_RUNS sets how many.
 */
import './setup.js';
import * as fc from 'fast-check';
import { beforeEach, expect, it } from 'vitest';
import { movesOfGradeLevel } from '../data-api/classDetails.ts';
import { askGradeLevel, readDetailsTab } from '../features/class-settings/model/details.ts';
import { gradesShown, madeUpClass, scoresOn, seedClass } from './helpers/class-with-grades.js';

const RUNS = Number(process.env.FC_RUNS) || 150;
let classes = 0;
const reached = new Set();

beforeEach(() => reached.clear());

/** The grades that differ between the two, as `gradeMoves` answers them. */
const differing = (before, after) =>
  Object.keys(before)
    .filter(key => key in after && before[key] !== after[key])
    .map(key => [key, before[key], after[key]])
    .sort();
const asked = moves => moves.map(({ term, studentId, from, to }) => [`${term} ${studentId}`, from, to]).sort();

/** What the page would say, then today's save, and what it did. */
function askThenSave(made, ask, save) {
  const cid = 'moves' + classes++; // a new class each time: nothing kept from the last one
  seedClass(cid, made);
  const [before, stored, inView] = [
    gradesShown(cid),
    JSON.stringify([COURSES[cid], getCourseConfig(cid)]),
    getActiveTerm(cid),
  ];
  const moves = ask(cid);
  expect(JSON.stringify([COURSES[cid], getCourseConfig(cid)]), 'asking saves nothing').toBe(stored);
  expect(getActiveTerm(cid)).toEqual(inView);
  expect(gradesShown(cid), 'asking leaves every grade as it was').toEqual(before);
  save(cid);
  const did = differing(before, gradesShown(cid));
  expect(asked(moves)).toEqual(did);
  return { cid, moves };
}

const note = (name, isSo) => isSo && reached.add(name);
function noteClass(made) {
  note(made.gradingSystem, true);
  note(made.calcMethod, true);
  note('an empty class', !made.size);
  note('a class of one', made.size === 1);
  note('a withdrawn student', made.withdrawn && made.size > 2);
  note('a term in view', made.termInView && made.terms !== 'none');
  note('a level set by hand', made.size && made.overrides[0]);
  made.pieces.forEach((piece, i) => {
    if (!made.size || !scoresOn(piece, i, 0).length) return;
    note('scored ' + piece.kind, true);
    note('a draft with a mark', piece.isDraft);
    note('a pair', piece.isPair);
    note('an own total', piece.kind === 'points' && piece.marks[0].ownTotal);
    note('scored and ' + piece.marks[0].status, true);
  });
}
const CLASSES = [
  ...['proficiency', 'letter', 'both', 'average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg'],
  ...['an empty class', 'a class of one', 'a withdrawn student', 'a term in view', 'a level set by hand'],
  ...['proficiency', 'points', 'complete', 'rubric'].map(kind => 'scored ' + kind),
  ...['a draft with a mark', 'a pair', 'an own total', 'scored and NS', 'scored and EXC', 'scored and LATE'],
];

async function holds(property, wanted) {
  await fc.assert(property, { numRuns: RUNS });
  const unreached = () => wanted.filter(name => !reached.has(name));
  for (let more = 0; more < 10 && unreached().length; more++) await fc.assert(property, { numRuns: 100 });
  expect(unreached()).toEqual([]);
}

const LONG = { timeout: 60000 + RUNS * 200 };

it(`names each grade a new grade level moves, on ${RUNS} made-up classes (O4, O5)`, LONG, async () => {
  const typed = fc.constantFrom('8', ' 12 ', '', 'K', '10-12', 'Grade 9');
  const same = fc.asyncProperty(madeUpClass, typed, async (made, grade) => {
    const today = cid => {
      DashClassManager.resetState();
      DashClassManager.configure({ activeCourse: cid, onRender() {}, onCourseChange() {} });
      DashClassManager.openClassManager();
      DashClassManager.handleBlur({ dataset: { actionBlur: 'cmUpdateGrade' }, value: grade, style: {}, focus() {} });
      expect(COURSES[cid].gradeLevel).toBe(grade.trim());
    };
    const { moves } = askThenSave(made, cid => movesOfGradeLevel(cid, grade), today);
    noteClass(made);
    note('a grade moved', moves.length);
    note(
      'a grade on a report moved',
      moves.some(({ term }) => term),
    );
    note('a percent already set', made.roundPercent !== undefined && made.gradingSystem !== 'proficiency');
  });
  await holds(same, [...CLASSES, 'a grade moved', 'a grade on a report moved', 'a percent already set']);
});

it('asks about a new grade level only when a grade would move, or when the class hasn’t loaded (O4, O5)', async () => {
  const [made] = await fc.sample(madeUpClass, { numRuns: 1, seed: 1 });
  const piece = { kind: 'points', isPair: false, tagIds: [], isDraft: false, category: 1, date: '2026-10-01' };
  const marks = Array.from({ length: 6 }, () => ({ level: null, mod: 0, ownTotal: null, part: 0.8125, status: null }));
  const letter = { gradingSystem: 'letter', gradeLevel: '8', roundPercent: undefined, terms: 'none', size: 6 };
  const plain = {
    ...made,
    ...letter,
    withdrawn: false,
    bases: made.bases.map(() => null),
    pieces: [{ ...piece, marks }],
  };
  seedClass('asks', plain);
  expect(askGradeLevel('asks', '9')).toBeNull();
  expect(askGradeLevel('asks', ' 8 ')).toBeNull();
  expect(askGradeLevel('asks', '10')?.words[0]).toBe('6 students’ grades would change.');
  const loaded = isClassLoaded;
  isClassLoaded = () => false;
  const unread = askGradeLevel('asks', '9');
  isClassLoaded = loaded;
  expect(unread?.words).toEqual(['This class hasn’t loaded, so FullVision can’t say whose grades would change.']);
  expect(readDetailsTab('asks')?.boxes[1].text).toBe('8');
  expect(readDetailsTab('nobody’s')).toBeNull();
});
