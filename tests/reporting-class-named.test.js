/**
 * Write Comments while the server names a class just made: its address still has the id it had first, and the student
 * open must stay open (features/reporting/model/page.ts, studentAsked).
 */
import './setup.js';
import { afterEach, expect, it } from 'vitest';
import { readWriteComments, studentAsked } from '../features/reporting/model/page.ts';
import { _onCourseCreated } from '../shared/data-created.ts';

const LOCAL = 'cabc123';
const NAMED = 'c0000000-0000-4000-8000-000000000001';
const OTHER = 'c0000000-0000-4000-8000-000000000002';
const STUDENTS = ['Ana', 'Ben', 'Cy'].map(name => ({
  id: `s-${name}`,
  firstName: name,
  lastName: name,
  designations: [],
}));
/** Who Write Comments shows in this class, at an address with this class and student in it. */
const shownAt = (classId, course, student) =>
  readWriteComments(classId, studentAsked(classId, course, student)).shown?.student.id;

afterEach(() => {
  for (const cid of [LOCAL, NAMED]) delete _cache.students[cid];
  saveCourses({});
});

it('keeps the student open, not the first, when the class gets its id from the server', () => {
  saveCourses({ [LOCAL]: { id: LOCAL, name: 'Drama', __pendingLocalId: LOCAL } });
  setActiveCourse(LOCAL);
  saveStudents(LOCAL, STUDENTS);
  expect(shownAt(LOCAL, LOCAL, 's-Ben')).toBe('s-Ben');
  _onCourseCreated({ kind: 'course', localId: LOCAL, cid: LOCAL }, NAMED);
  setActiveCourse(NAMED);
  expect(getStudents(NAMED)).toHaveLength(3);
  expect(shownAt(NAMED, LOCAL, 's-Ben')).toBe('s-Ben');
  // Another class's address names nobody in this one.
  expect(studentAsked(NAMED, OTHER, 's-Ben')).toBe('');
});
