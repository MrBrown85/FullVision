/**
 * A student's page open on a class or a student made a moment ago (features/student/model/page.ts): the server names
 * them, and the page follows, though its address still has the first id.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readStudentPage } from '../features/student/model/page.ts';
import { CID, ENR, openClass, signIn } from './helpers/signed-in-class.js';

const LINK = { tab: '', observation: '', hadWork: false };
let server;
beforeEach(async () => {
  server = signIn();
  await openClass(server.fake);
});
afterEach(() => server.signOut());

it('follows a new student to the id the server gives them', () => {
  const [student] = getStudents(CID);
  _cache.students[CID] = [{ ...student, id: 'stnew1' }];
  _rekey(CID, 'student', 'stnew1', ENR, null);
  const { state, shown } = readStudentPage(CID, 'stnew1', LINK);
  expect([state, shown?.student.id]).toEqual(['found', ENR]);
});

it('follows a new class to its id', () => {
  const course = COURSES[CID];
  course.__pendingLocalId = 'cnew1';
  const { classId, state } = readStudentPage('cnew1', ENR, LINK);
  delete course.__pendingLocalId;
  expect([classId, state]).toEqual([CID, 'found']);
});
