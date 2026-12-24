/**
 * What the door says of a class's assessments (data-api/classAssignments.ts) around a change of class: each class's
 * list is its own, and a class still opening, or one that could not be opened, is never said to have none.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepFolderClosed, readAssignments } from '../data-api/classAssignments.ts';
import { readClassState } from '../data-api/classes.ts';
import { openClassId } from '../data-api/open.ts';
import { NOTHING_ASKED, pressCard, pressFolder } from '../features/assignments/model/asked.ts';
import { readWorkList } from '../features/assignments/model/list.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _rekey } from '../shared/data-rekey.ts';
import { U, seedClass, clearClass, signIn } from './helpers/pin-save-paths.js';

const [FIRST, SECOND] = [U(1), U(2)];
const work = (n, title) => ({ id: U(30 + n), title, tagIds: [], date: '2026-10-10' });

/** The page as the open class's screen draws it: every read is asked with the class that is open now. */
function page() {
  const cid = openClassId();
  const { empty, loose } = readWorkList(cid, NOTHING_ASKED);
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
  ClassCopies.remove('students', SECOND); // no copy of this one is kept here
  _loadError[SECOND] = { at: 0, message: 'offline' };
  expect(page()).toEqual({ cid: SECOND, empty: 'Assignments Didn’t Load', titles: [] });
  _loadError[FIRST] = { at: 0, message: 'offline' };
  setActiveCourse(FIRST);
  expect(page()).toEqual({ cid: FIRST, empty: null, titles: ['Tide Pools', 'Rock Cycle'] });
  delete _loadError[FIRST];
});

it('keeps a card just made open once the server has named it', () => {
  saveModules(FIRST, [{ id: U(61), name: 'Unit 1', color: '#6366f1' }]);
  saveAssessments(FIRST, [{ ...work(1, 'Tide Pools'), id: 'amade1', moduleId: U(61) }]);
  const asked = pressCard(NOTHING_ASKED, 'amade1');
  const unit = () => readWorkList(FIRST, asked).folders[0];
  expect(unit().cards).toMatchObject([{ id: 'amade1', isOpen: true }]);
  _rekey(FIRST, 'assessment', 'amade1', U(39));
  expect(unit().cards).toMatchObject([{ id: U(39), isOpen: true }]);
  // A press on it, or on its folder, then closes it.
  expect(pressCard(asked, U(39)).open).toEqual([]);
  expect(pressFolder(asked, unit()).open).toEqual([]);
});

it('closes a folder on a full disk too, where nothing can be written (F9)', () => {
  saveModules(FIRST, [{ id: U(61), name: 'Unit 1', color: '#6366f1' }]);
  const isOpen = () => readWorkList(FIRST, NOTHING_ASKED).folders[0].isOpen;
  expect(isOpen()).toBe(true);
  const real = localStorage.setItem;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  localStorage.setItem = () => {
    throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
  };
  try {
    keepFolderClosed(FIRST, U(61), true);
    expect(isOpen()).toBe(false);
  } finally {
    localStorage.setItem = real;
    warn.mockRestore();
    keepFolderClosed(FIRST, U(61), false);
  }
});

it('sends a folder the teacher closes though this device had it closed: another may have opened it since (F9)', () => {
  const server = signIn();
  const save = vi.spyOn(v2, 'saveTeacherPreferences').mockResolvedValue({});
  keepFolderClosed(FIRST, U(61), true);
  keepFolderClosed(FIRST, U(61), true);
  const sent = { dashboard_prefs: { closedModules: { [FIRST]: [U(61)] } } };
  expect(save.mock.calls).toEqual([[sent], [sent]]);
  save.mockRestore();
  server.signOut();
});
