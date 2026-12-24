/**
 * What the door does with a save it can't make (data-api/classStudents.ts): it says so, and leaves the class as it is. And
 * a new student's row, which stays one row when the server names them.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The tests' document carries no events, and the door hears of a new id from one, so it is imported after this.
const events = new EventTarget();
document.addEventListener = events.addEventListener.bind(events);
document.dispatchEvent = events.dispatchEvent.bind(events);
const access = await import('../data-api/access.ts');
const { readStudentRows, saveStudentDetail, setDesignation } = await import('../data-api/classStudents.ts');

vi.mock('../data-api/access.ts', { spy: true });

const CID = 'door-class';
const LOCAL = 'smf3x2new';
const SERVER = '22222222-2222-4222-8222-222222222222';
const sol = { id: LOCAL, firstName: 'Sol', lastName: 'Zimmer', sortName: 'Zimmer Sol', designations: [] };
const maya = { id: 'maya', firstName: 'Maya', lastName: 'Okonkwo', sortName: 'Okonkwo Maya', designations: ['Q'] };

const put = students => {
  _cache.students[CID] = students;
  localStorage.setItem(`gb-students-${CID}`, JSON.stringify(students));
};
const kept = () => localStorage.getItem(`gb-students-${CID}`);
const saves = [id => saveStudentDetail(CID, id, 'firstName', 'Solomon'), id => setDesignation(CID, id, 'K', true)];

beforeEach(() => {
  saveCourses({ [CID]: { id: CID, name: 'Science 8' } });
  put([sol, maya]);
});
afterEach(() => vi.mocked(access.may).mockReset());

it('refuses a save for a student who is not in the class', () => {
  const before = kept();
  expect(saves.map(save => save('nobody'))).toEqual(['not saved', 'not saved']);
  expect(kept()).toBe(before);
});

it('refuses to save a list with a row it can’t read: a row left out counts as a withdrawal', () => {
  put([sol, { ...maya, id: 42 }]);
  const before = kept();
  expect(saves.map(save => save(LOCAL))).toEqual(['not saved', 'not saved']);
  expect(kept()).toBe(before);
});

it('refuses a teacher who can only view the class', () => {
  const before = kept();
  vi.mocked(access.may).mockImplementation((classId, need) => need === 'view');
  expect(saves.map(save => save(LOCAL))).toEqual(['not allowed', 'not allowed']);
  expect(kept()).toBe(before);
});

it('keeps a new student’s row, and what was typed in it, when the server names them', () => {
  const rowOf = name => readStudentRows(CID, 'lastName').find(row => row.lastName === name);
  const before = rowOf('Zimmer');
  _rekey(CID, 'student', LOCAL, SERVER);
  const after = rowOf('Zimmer');
  expect([before.id, after.id]).toEqual([LOCAL, SERVER]);
  expect(after.key).toBe(before.key);
  // Saved by the id the box was drawn with.
  expect(saveStudentDetail(CID, before.id, 'firstName', 'Solomon')).toBeNull();
  expect(rowOf('Zimmer')).toMatchObject({ id: SERVER, firstName: 'Solomon' });
  expect(readStudentRows(CID, 'lastName')).toHaveLength(2);
});
