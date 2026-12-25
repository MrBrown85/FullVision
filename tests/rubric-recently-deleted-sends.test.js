/**
 * What the rebuilt web app sends the server for a deleted rubric (shared/data-recently-deleted-rubrics.ts), before and
 * after the server keeps one (migrations/2026122401_rubric_recently_deleted.sql, whose own rehearsal is
 * migrations/local-test/rubric_recently_deleted.py).
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { clearClass, seedClass, settle, signIn, U } from './helpers/pin-save-paths.js';
import { areRubricsKept, deleteRubric } from '../data-api/rubricDelete.ts';
import { restoreRubric } from '../data-api/deletedRubrics.ts';
import { deleteWork, hasDeleted, restoreDeleted } from '../data-api/recentlyDeleted.ts';
import { RecentlyDeleted } from '../shared/data-recently-deleted.ts';

const [CID, AVA, LAB, QUIZ, RUBRIC, ROW] = [U(1), U(11), U(31), U(32), U(71), U(72)];
const onRubric = (id, title) => ({ id, title, rubricId: RUBRIC, tagIds: [], date: '2026-10-05' });
const entry = (id, assessmentId) => ({ id, assessmentId, tagId: ROW, score: 3, date: '2026-10-05' });

let session, wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => false;
  localStorage.clear();
  session = signIn();
  _teacherId = 'teacher';
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  const rubrics = [
    { id: RUBRIC, name: 'Lab Report', criteria: [{ id: ROW, name: 'Evidence', tagIds: [], levels: {} }] },
  ];
  const assessments = [onRubric(LAB, 'Lab'), onRubric(QUIZ, 'Quiz')];
  seedClass(CID, {
    students: [{ id: AVA, firstName: 'Ava', lastName: 'Lee' }],
    rubrics,
    assessments,
    scores: { [AVA]: [entry(U(81), LAB), entry(U(82), QUIZ)] },
  });
  _rememberServerState('rubrics', CID, structuredClone(rubrics));
  _rememberServerState('assessments', CID, structuredClone(assessments));
});
afterEach(() => {
  clearClass(CID);
  v2Queue.clear();
  session.signOut();
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

const loaded = more => RecentlyDeleted.loaded(CID, { recently_deleted: 0, ...more });
const sent = () => session.since().filter(([name]) => /rubric|assessment/.test(name));

it('until the server keeps one, sends the delete alone, as today, and holds nothing to restore', async () => {
  loaded({});
  expect(areRubricsKept(CID)).toBe(false);
  deleteRubric(CID, RUBRIC);
  await settle();
  expect(sent()).toEqual([['delete_rubric', { p_id: RUBRIC }]]);
  expect(hasDeleted(CID)).toBe(false);
});

it('restores one with its links and scores at once, and sends only the restore', async () => {
  loaded({ recently_deleted_rubrics: 0 });
  const was = structuredClone([getRubrics(CID), getAssessments(CID), getScores(CID)]);
  deleteRubric(CID, RUBRIC);
  await settle();
  expect(sent()).toEqual([['delete_rubric', { p_id: RUBRIC }]]);
  expect(getAssessments(CID).some(({ rubricId }) => rubricId)).toBe(false);
  expect(hasDeleted(CID)).toBe(true);
  restoreRubric(CID, RUBRIC).catch(() => {});
  await settle();
  expect(sent()).toEqual([['restore_rubric', { p_id: RUBRIC, p_idempotency_key: '<key>' }]]);
  expect([getRubrics(CID), getAssessments(CID), getScores(CID)]).toEqual(was);
});

it('restores an assessment with the rubric deleted after it, which the server brings back itself', async () => {
  loaded({ recently_deleted_rubrics: 0 });
  deleteWork(CID, LAB);
  deleteRubric(CID, RUBRIC);
  await settle();
  sent();
  restoreDeleted(CID, LAB).catch(() => {});
  await settle();
  expect(sent().map(([name]) => name)).toEqual(['restore_assessment']);
  expect(getRubrics(CID).map(({ id }) => id)).toEqual([RUBRIC]);
  expect(getAssessments(CID).map(({ rubricId }) => rubricId)).toEqual([RUBRIC, RUBRIC]);
  expect(getScores(CID)[AVA]).toHaveLength(2);
});
