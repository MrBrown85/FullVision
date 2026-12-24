// The Assignments list's rules. Each test names the lines of docs/plans/assignments-parity.md it proves.
import { expect, it } from 'vitest';
import type { ClassState } from '../../../data-api/classes.ts';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { toAssessmentId, toModuleId } from '../../../data-api/ids.ts';
import type { WorkAsked } from '../model/asked.ts';
import { NOTHING_ASKED, pressCard, pressFolder, UNGROUPED } from '../model/asked.ts';
import type { WorkListed } from '../model/list.ts';
import { listOf } from '../model/list.ts';
import { madeModule, madeWork } from './made.ts';

const TODAY = '2026-10-16';
const listed = (assignments: readonly Assignment[], more: Partial<WorkListed> = {}): WorkListed => ({
  state: 'here',
  assignments,
  modules: [],
  closed: [],
  today: TODAY,
  studentsHavePage: true,
  categories: [],
  takesWork: false,
  lists: {},
  copies: {},
  listening: {},
  asking: {},
  ...more,
});
const cardOf = (work: Assignment, more: Partial<WorkListed> = {}, asked: WorkAsked = NOTHING_ASKED) => {
  const [card] = listOf(listed([work], more), asked).loose;
  if (!card) throw new Error('No card was made.');
  return card;
};
const namesOf = (work: Assignment, more: Partial<WorkListed> = {}) => cardOf(work, more).chips.map(({ name }) => name);
const opened = (...titles: readonly string[]): WorkAsked => ({
  ...NOTHING_ASKED,
  open: titles.map(toAssessmentId),
});

it('says Draft, and that only the teacher sees it (D11)', () => {
  expect(cardOf(madeWork('Plan', { isDraft: true }))).toMatchObject({ isDraft: true });
  expect(cardOf(madeWork('Plan', { isDraft: true })).chips.at(-1)).toMatchObject({
    name: 'Draft',
    tip: 'Only you see it until you assign it',
  });
});

it('says when students will see assigned work dated ahead, only while they have their page (D12)', () => {
  const ahead = madeWork('Fair', { assigned: '2026-11-20' });
  expect(namesOf(ahead).at(-1)).toBe('Students See It Nov 20');
  expect(namesOf(ahead, { studentsHavePage: false })).not.toContain('Students See It Nov 20');
  expect(namesOf(madeWork('Fair', { assigned: TODAY })).join()).not.toContain('Students See It');
  expect(namesOf(ahead, { today: '2026-11-20' }).join()).not.toContain('Students See It'); // the day has come
  expect(namesOf(madeWork('Next', { assigned: '2027-09-08' })).at(-1)).toBe('Students See It Sep 8, 2027');
  expect(namesOf(madeWork('Fair', { assigned: '2026-11-20', isDraft: true })).at(-1)).toBe('Draft');
});

it('reads its dates as assigned, then due, only the first with no due date, each with its year (D13)', () => {
  expect(cardOf(madeWork('Essay', { due: '2026-10-17' })).dates).toBe('Oct 10, 2026 → Oct 17, 2026');
  expect(cardOf(madeWork('Essay')).dates).toBe('Oct 10, 2026');
  expect(cardOf(madeWork('Essay', { due: '2027-09-15' })).dates).toBe('Oct 10, 2026 → Sep 15, 2027');
  expect(cardOf(madeWork('Plan', { assigned: '' })).dates).toBe('');
});

it('counts what is missing, to grade, to return and returned, each only when there is some (D14)', () => {
  const counts = { missing: 1, toGrade: 3, toReturn: 4, returned: 12 };
  expect(cardOf(madeWork('Essay', { counts })).counts).toMatchObject([
    { look: 'missing', name: '1 Missing', tip: '1 student labelled Missing' },
    { look: 'toGrade', name: '3 To Grade' },
    { look: 'toReturn', name: '4 To Return' },
    { look: 'plain', name: '12 Returned' },
  ]);
  const two = cardOf(madeWork('Essay', { counts: { ...counts, missing: 2, toGrade: 0, toReturn: 0 } })).counts;
  expect(two.map(({ name, tip }) => [name, tip])).toEqual([
    ['2 Missing', '2 students labelled Missing'],
    ['12 Returned', ''],
  ]);
  expect(cardOf(madeWork('Essay')).counts).toEqual([]);
});

it('shows its description only once it is opened (D1, D23)', () => {
  const work = madeWork('Essay', { description: 'Two pages.\nDouble spaced.' });
  expect(cardOf(work)).toMatchObject({ isOpen: false, body: '' });
  expect(cardOf(work, {}, opened('Essay'))).toMatchObject({ isOpen: true, body: 'Two pages.\nDouble spaced.' });
  expect(pressCard(pressCard(NOTHING_ASKED, work.id), work.id).open).toEqual([]);
});

it('says of an open Draft that students can’t see it, and from when they would (D24)', () => {
  const plan = madeWork('Plan', { isDraft: true, description: 'Not shown on a Draft.', assigned: '2026-11-20' });
  expect(cardOf(plan, {}, opened('Plan')).body).toBe(
    'Students can’t see this yet, and it isn’t in the gradebook. Once assigned, students see it from Nov 20.',
  );
  expect(cardOf({ ...plan, assigned: TODAY }, {}, opened('Plan')).body).toBe(
    'Students can’t see this yet, and it isn’t in the gradebook.',
  );
});

it('says what an open card’s chips mean, in their order, and nothing of those whose name says enough', () => {
  const core = (code: string, name: string) => ({ code, name, colour: '', words: '' });
  const talk = madeWork('Talk', {
    rubric: 'Talk Rubric',
    scoring: 'points',
    factor: '2×',
    factorTimes: '2',
    coreCompetencies: [
      core('COM', 'Communicating'),
      core('CT', 'Creative Thinking'),
      core('CRT', 'Critical & Reflective Thinking'),
    ],
    counts: { missing: 1, toGrade: 0, toReturn: 0, returned: 0 },
  });
  expect(cardOf(talk).means).toBe('');
  expect(cardOf(talk, {}, opened('Talk')).means).toBe(
    'Category worth 30% of the course grade. Counts 2 times as much as work at Factor 1×. ' +
      'COM:\u00a0Communicating\u00a0· CT:\u00a0Creative Thinking\u00a0· CRT:\u00a0Critical & Reflective Thinking',
  );
  const plain = { name: 'No Category', fill: '', words: '', weight: null, isGone: false };
  const meansOf = (more: Partial<Assignment>) => cardOf(madeWork('Quiz', more), {}, opened('Quiz')).means;
  expect(meansOf({ category: plain })).toBe('');
  const needs = cardOf(madeWork('Quiz', { category: null })).chips[0]?.tip;
  expect(meansOf({ category: null, scoring: 'dibels' })).toBe(
    `${needs} A DIBELS 8 benchmark. It counts toward no grade.`,
  );
});

const [unit1, unit2] = [madeModule('Unit 1'), madeModule('Unit 2')];
const inUnit1 = (title: string) => madeWork(title, { moduleId: unit1.id });
const works = [inUnit1('Essay'), madeWork('Quiz'), inUnit1('Lab'), madeWork('Lost', { moduleId: toModuleId('gone') })];
const foldersOf = (more: Partial<WorkListed> = {}, asked: WorkAsked = NOTHING_ASKED) =>
  listOf(listed(works, { modules: [unit1, unit2], ...more }), asked).folders;
const shapeOf = (folders: ReturnType<typeof foldersOf>) =>
  folders.map(({ name, count, isOpen, cards }) => [name, count, isOpen, cards.map(({ title }) => title).join()]);

it('keeps the order it is given, with no folders in a class with no modules (A15, F7)', () => {
  const list = listOf(listed(works), NOTHING_ASKED);
  expect(list.loose.map(({ title }) => title)).toEqual(['Essay', 'Quiz', 'Lab', 'Lost']);
  expect(list.folders).toEqual([]);
});

it('puts each card in its module’s folder with a count, and the rest in Ungrouped Assignments (F1, F7)', () => {
  expect(shapeOf(foldersOf())).toEqual([
    ['Unit 1', '2 Assignments', true, 'Essay,Lab'],
    ['Unit 2', '0 Assignments', true, ''],
    ['Ungrouped Assignments', '2 Assignments', true, 'Quiz,Lost'],
  ]);
  const one = listOf(listed([inUnit1('Essay')], { modules: [unit1] }), NOTHING_ASKED).folders;
  expect(one.map(({ count }) => count)).toEqual(['1 Assignment', '0 Assignments']);
});

it('shows Ungrouped Assignments closed, as a heading alone, when nothing is in it (F8)', () => {
  const [, ungrouped] = listOf(listed([inUnit1('Essay')], { modules: [unit1] }), NOTHING_ASKED).folders;
  expect(ungrouped).toMatchObject({ key: UNGROUPED, isOpen: false, cards: [] });
});

it('opens with the folders the teacher left closed still closed (F9)', () => {
  const folders = foldersOf({ closed: [unit1.id, UNGROUPED] });
  expect(folders.map(({ isOpen }) => isOpen)).toEqual([false, true, false]);
});

it('closes the cards open in a folder that a press closes, and none in one it opens (F9)', () => {
  const asked = opened('Essay', 'Quiz');
  const [first] = foldersOf({}, asked);
  if (!first) throw new Error('No folder was made.');
  expect(first).toMatchObject({ isOpen: true });
  const after = pressFolder(asked, first);
  expect([...after.open]).toEqual(['Quiz']);
  // Kept closed, it shows closed, and a press on it then closes no card anywhere.
  const [now] = foldersOf({ closed: [unit1.id] }, after);
  expect(now).toMatchObject({ isOpen: false });
  if (!now) throw new Error('No folder was made.');
  expect([...pressFolder(after, now).open]).toEqual(['Quiz']);
});

it('says an open module with no work has none yet, and Ungrouped Assignments once it is pressed (F1, F8)', () => {
  expect(foldersOf().map(({ hint }) => hint)).toEqual(['', 'Drop assignments here or create a new one', '']);
  const filed = listed([inUnit1('Essay')], { modules: [unit1] });
  const [, ungrouped] = listOf(filed, NOTHING_ASKED).folders;
  if (!ungrouped) throw new Error('No folder was made.');
  const [, pressed] = listOf(filed, pressFolder(NOTHING_ASKED, ungrouped)).folders;
  expect(pressed).toMatchObject({ isOpen: true, hint: 'Drop an assignment here to take it out of its module' });
});

it('shows a closed folder open while a card in it is open, and a press then closes it (F10)', () => {
  const [held] = foldersOf({ closed: [unit1.id] }, opened('Lab'));
  expect(held).toMatchObject({ isOpen: true });
  if (!held) throw new Error('No folder was made.');
  const [after] = foldersOf({ closed: [unit1.id] }, pressFolder(opened('Lab'), held));
  expect(after).toMatchObject({ isOpen: false });
});

it('says a class with none has none, with what to do next (D26)', () => {
  expect(listOf(listed([]), NOTHING_ASKED).empty).toEqual({
    title: 'No Assessments Yet',
    hint: 'Create your first assessment to start grading.',
    canTryAgain: false,
  });
  expect(listOf(listed(works), NOTHING_ASKED).empty).toBeNull();
});

it('calls a chip with a tip by its name and its tip, and by its full name where it has one (D22)', () => {
  const crt = { code: 'CRT', name: 'Critical & Reflective Thinking', colour: '', words: '' };
  const { chips, counts } = cardOf(
    madeWork('Quiz', {
      scoring: 'points',
      points: '10',
      coreCompetencies: [crt],
      counts: { missing: 0, toGrade: 1, toReturn: 0, returned: 0 },
    }),
  );
  expect([...chips.slice(1), ...counts].map(({ spoken }) => spoken)).toEqual([
    '10 Points: Scored in points.',
    'CRT, Critical & Reflective Thinking: Core Competency',
    '', // no tip: it is read as its own words
  ]);
});

it('offers a quiz only to a class whose students have their page to take it on (D26)', () => {
  expect(listOf(listed([]), NOTHING_ASKED).mayMakeQuiz).toBe(true);
  expect(listOf(listed([], { studentsHavePage: false }), NOTHING_ASKED).mayMakeQuiz).toBe(false);
});

it('offers to make work except where it says the class did not load', () => {
  const mayMake = (state: ClassState, assignments: readonly Assignment[] = []) =>
    listOf(listed(assignments, { state }), NOTHING_ASKED).mayMake;
  expect((['here', 'offline', 'coming', 'unchecked'] as const).map(state => mayMake(state))).not.toContain(false);
  expect(mayMake('failed')).toBe(false);
  expect(mayMake('failed', works)).toBe(true); // the copy kept here shows
});

it('never says a class has none while it is still opening, or when it could not be loaded', () => {
  expect(listOf(listed([], { state: 'coming' }), NOTHING_ASKED).empty).toBeNull();
  expect(listOf(listed([], { state: 'failed' }), NOTHING_ASKED).empty).toMatchObject({
    title: 'Assignments Didn’t Load',
    canTryAgain: true,
  });
  expect(listOf(listed(works, { state: 'failed' }), NOTHING_ASKED).empty).toBeNull(); // the copy kept here shows
});

it('says a class’s modules are empty, and offers to make the first, only when it is known to have none (D26, F8)', () => {
  const said = (state: ClassState) => {
    const { empty, folders, hasNone } = listOf(listed([], { state, modules: [unit1] }), NOTHING_ASKED);
    return [empty?.title, folders.map(({ hint }) => hint).join(' '), hasNone];
  };
  const none = 'Drop assignments here or create a new one Drop an assignment here to take it out of its module';
  expect(said('here')).toEqual(['No Assessments Yet', none, true]);
  expect(said('offline')).toEqual(said('here'));
  expect(said('coming')).toEqual([undefined, ' ', false]);
  expect(said('unchecked')).toEqual(['Checking for updates…', ' ', false]);
  expect(said('failed')).toEqual(['Assignments Didn’t Load', ' ', false]);
});

it('counts a folder’s work only when it is known, though a copy kept here is counted (F1)', () => {
  const counts = (state: ClassState, assignments: readonly Assignment[] = []) =>
    listOf(listed(assignments, { state, modules: [unit1] }), NOTHING_ASKED).folders.map(({ count }) => count);
  const none = ['0 Assignments', '0 Assignments'];
  expect(counts('here')).toEqual(none);
  expect(counts('offline')).toEqual(none);
  expect(counts('coming')).toEqual(['', '']);
  expect(counts('unchecked')).toEqual(['', '']);
  expect(counts('failed')).toEqual(['', '']);
  expect(counts('failed', [inUnit1('Essay')])).toEqual(['1 Assignment', '']);
});
