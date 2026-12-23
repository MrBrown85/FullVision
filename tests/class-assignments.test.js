/**
 * What the door says of a class's assessments (data-api/classAssignments.ts) around a change of class: each class's
 * list is its own, and a class still opening, or one that could not be opened, is never said to have none.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readAssignments, readClosedModules, readStudentsHavePage } from '../data-api/classAssignments.ts';
import { readClassState } from '../data-api/classes.ts';
import { readToday } from '../data-api/classObservations.ts';
import { readModules } from '../data-api/competencies.ts';
import { openClassId } from '../data-api/open.ts';
import { listOf, NOTHING_ASKED } from '../features/assignments/model/list.ts';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const [FIRST, SECOND] = [U(1), U(2)];
const work = (n, title) => ({ id: U(30 + n), title, tagIds: [], date: '2026-10-10' });

/** The page as the open class's screen draws it: every read is asked with the class that is open now. */
function page() {
  const cid = openClassId();
  const listed = {
    state: readClassState(cid),
    assignments: readAssignments(cid),
    modules: readModules(cid),
    closed: readClosedModules(cid),
    today: readToday(cid),
    studentsHavePage: readStudentsHavePage(cid),
  };
  const { empty, loose } = listOf(listed, NOTHING_ASKED);
  return { cid, empty: empty && empty.title, titles: loose.map(({ title }) => title) };
}

beforeEach(() => {
  seedClass(FIRST, { assessments: [work(1, 'Tide Pools'), work(2, 'Rock Cycle')] });
  seedClass(SECOND, { assessments: [] });
  setActiveCourse(FIRST);
});
afterEach(() => {
  delete _loadError[SECOND];
  clearClass(FIRST);
  clearClass(SECOND);
});

it('never shows another class’s assessments, nor says None, just after the class changes with its read in flight (D26)', async () => {
  expect(page()).toEqual({ cid: FIRST, empty: null, titles: ['Tide Pools', 'Rock Cycle'] });
  const opening = switchActiveCourse(SECOND);
  // The second class is open and its read has not answered: nothing of the first, and no word that it has none.
  expect(page()).toEqual({ cid: SECOND, empty: null, titles: [] });
  expect(readClassState(SECOND)).toBe('coming');
  await opening;
  expect(page()).toEqual({ cid: SECOND, empty: 'No Assessments Yet', titles: [] });
  // The first class's own list was not touched by the change.
  expect(readAssignments(FIRST).map(({ title }) => title)).toEqual(['Tide Pools', 'Rock Cycle']);
});

it('says a class that could not be opened did not load, and shows the copy kept here when there is one (D26)', () => {
  setActiveCourse(SECOND);
  _loadError[SECOND] = { at: 0, message: 'offline' };
  expect(page()).toEqual({ cid: SECOND, empty: 'Assignments Didn’t Load', titles: [] });
  _loadError[FIRST] = { at: 0, message: 'offline' };
  setActiveCourse(FIRST);
  expect(page()).toEqual({ cid: FIRST, empty: null, titles: ['Tide Pools', 'Rock Cycle'] });
  delete _loadError[FIRST];
});
