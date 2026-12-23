// The Assignments list's rules. Each test names the lines of docs/plans/assignments-parity.md it proves.
import { expect, it } from 'vitest';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { toAssessmentId, toModuleId } from '../../../data-api/ids.ts';
import type { Asked, Listed } from '../model/list.ts';
import { listOf, NOTHING_ASKED, pressCard, pressFolder, UNGROUPED } from '../model/list.ts';
import { madeModule, madeWork } from './made.ts';

const TODAY = '2026-10-16';
const listed = (assignments: readonly Assignment[], more: Partial<Listed> = {}): Listed => ({
  state: 'here',
  assignments,
  modules: [],
  closed: [],
  today: TODAY,
  studentsHavePage: true,
  ...more,
});
const cardOf = (work: Assignment, more: Partial<Listed> = {}, asked: Asked = NOTHING_ASKED) => {
  const [card] = listOf(listed([work], more), asked).loose;
  if (!card) throw new Error('No card was made.');
  return card;
};
const namesOf = (work: Assignment, more: Partial<Listed> = {}) => cardOf(work, more).chips.map(({ name }) => name);
const opened = (...titles: readonly string[]): Asked => ({
  ...NOTHING_ASKED,
  open: new Set(titles.map(toAssessmentId)),
});

it('a card says its category, and what the category is worth (D4, D5)', () => {
  const [worth] = cardOf(madeWork('Essay')).chips;
  expect(worth).toMatchObject({ look: 'category', name: 'Essays', tip: 'Category worth 30% of the course grade.' });
  const nothing = { name: 'Practice', fill: '', words: '', weight: 0, isGone: false };
  expect(cardOf(madeWork('Drill', { category: nothing })).chips[0]?.tip).toBe(
    'Category worth 0%, so this work doesn’t count toward the course grade.',
  );
});

it('says Needs a Category in place of the pill, and of a category that is gone or was never given (D6)', () => {
  expect(cardOf(madeWork('Essay', { category: null })).chips[0]).toMatchObject({
    look: 'needs',
    name: 'Needs a Category',
    tip: 'This class has categories, so this work needs one. Edit the assignment to choose one.',
  });
  const none = { name: 'No Category', fill: '', words: '', weight: null, isGone: false };
  expect(cardOf(madeWork('Essay', { category: none })).chips[0]?.tip).toBe('This work has no category.');
  const gone = { ...none, name: 'Unknown Category', isGone: true };
  expect(cardOf(madeWork('Essay', { category: gone })).chips[0]?.tip).toBe('This work’s category can’t be found.');
});

it('says how it is scored, each with what that means (D7)', () => {
  const scored = (more: Partial<Assignment>) => cardOf(madeWork('Work', more)).chips.slice(1);
  expect(scored({ scoring: 'points', points: '20' })).toMatchObject([{ name: '20 Points', tip: 'Scored in points.' }]);
  expect(scored({ scoring: 'complete' })).toMatchObject([
    { name: 'Complete/Incomplete', tip: 'Scored Complete or Incomplete.' },
  ]);
  expect(scored({ scoring: 'dibels' })).toMatchObject([
    { name: 'DIBELS', tip: 'A DIBELS 8 benchmark. It counts toward no grade.' },
  ]);
  expect(scored({})).toMatchObject([{ name: 'Competencies', tip: 'Scored on each competency, with no rubric.' }]);
  expect(scored({ rubric: 'Lab Skills' })).toMatchObject([
    { name: 'Lab Skills', tip: 'The rubric used to grade this work.' },
  ]);
});

it('says a Factor other than 1 (D8)', () => {
  expect(namesOf(madeWork('Essay'))).not.toContain('Factor 1×');
  expect(cardOf(madeWork('Essay', { factor: '2×', factorTimes: '2' })).chips.at(-1)).toMatchObject({
    name: 'Factor 2×',
    tip: 'Counts 2 times as much as work at Factor 1×.',
  });
});

it('adds a chip for each Core Competency, and for Pair or Group (D9)', () => {
  const communicating = { code: 'COM', name: 'Communicating', colour: 'orange', words: 'brown' };
  const work = madeWork('Talk', { coreCompetencies: [communicating], together: 'Pair' });
  expect(cardOf(work).chips.slice(2)).toMatchObject([
    { look: 'core', name: 'COM', about: 'Communicating', tip: 'Core Competency', edge: 'orange', words: 'brown' },
    { look: 'quiet', name: 'Pair' },
  ]);
});

it('puts its chips in today’s order: category, rubric, scoring, Factor, Core Competencies, Pair, Draft (D3)', () => {
  const all = madeWork('All', {
    scoring: 'points',
    points: '10',
    rubric: 'Lab Skills',
    factor: '0.5×',
    coreCompetencies: [{ code: 'COL', name: 'Collaborating', colour: '', words: '' }],
    together: 'Group',
    isDraft: true,
  });
  expect(namesOf(all)).toEqual(['Essays', 'Lab Skills', '10 Points', 'Factor 0.5×', 'COL', 'Group', 'Draft']);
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

it('reads its dates as assigned, then due, only the first with no due date, with the year in another school year (D13)', () => {
  expect(cardOf(madeWork('Essay', { due: '2026-10-17' })).dates).toBe('Oct 10 → Oct 17');
  expect(cardOf(madeWork('Essay')).dates).toBe('Oct 10');
  expect(cardOf(madeWork('Essay', { due: '2027-09-15' })).dates).toBe('Oct 10 → Sep 15, 2027');
  expect(cardOf(madeWork('Plan', { assigned: '' })).dates).toBe('');
});

it('counts what is missing, to grade, to return and returned, each only when there is some (D14)', () => {
  const counts = { missing: 1, toGrade: 3, toReturn: 4, returned: 12 };
  expect(cardOf(madeWork('Essay', { counts })).counts).toMatchObject([
    { look: 'missing', name: '1 missing', tip: '1 student labelled Missing' },
    { look: 'toGrade', name: '3 to grade' },
    { look: 'toReturn', name: '4 to return' },
    { look: 'plain', name: '12 returned' },
  ]);
  const two = cardOf(madeWork('Essay', { counts: { ...counts, missing: 2, toGrade: 0, toReturn: 0 } })).counts;
  expect(two.map(({ name, tip }) => [name, tip])).toEqual([
    ['2 missing', '2 students labelled Missing'],
    ['12 returned', ''],
  ]);
  expect(cardOf(madeWork('Essay')).counts).toEqual([]);
});

it('shows its description only once it is opened (D1, D23)', () => {
  const work = madeWork('Essay', { description: 'Two pages.\nDouble spaced.' });
  expect(cardOf(work)).toMatchObject({ isOpen: false, body: '' });
  expect(cardOf(work, {}, opened('Essay'))).toMatchObject({ isOpen: true, body: 'Two pages.\nDouble spaced.' });
  expect(pressCard(pressCard(NOTHING_ASKED, work.id), work.id).open.size).toBe(0);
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

const [unit1, unit2] = [madeModule('Unit 1'), madeModule('Unit 2')];
const inUnit1 = (title: string) => madeWork(title, { moduleId: unit1.id });
const works = [inUnit1('Essay'), madeWork('Quiz'), inUnit1('Lab'), madeWork('Lost', { moduleId: toModuleId('gone') })];
const foldersOf = (more: Partial<Listed> = {}, asked: Asked = NOTHING_ASKED) =>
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

it('says an open module with no work has none yet, and nothing under Ungrouped Assignments (F1, F8)', () => {
  expect(foldersOf().map(({ hint }) => hint)).toEqual(['', 'No assignments in this module yet.', '']);
  const [, ungrouped] = listOf(listed([inUnit1('Essay')], { modules: [unit1] }), NOTHING_ASKED).folders;
  expect(ungrouped).toMatchObject({ hint: '' });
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

it('never says a class has none while it is still opening, or when it could not be loaded', () => {
  expect(listOf(listed([], { state: 'coming' }), NOTHING_ASKED).empty).toBeNull();
  expect(listOf(listed([], { state: 'failed' }), NOTHING_ASKED).empty).toMatchObject({
    title: 'Assignments Didn’t Load',
    canTryAgain: true,
  });
  expect(listOf(listed(works, { state: 'failed' }), NOTHING_ASKED).empty).toBeNull(); // the copy kept here shows
});
