/** The red message the old computer app (teacher/) shows for a save the guard blocks. It goes with it. What the guard
    blocks: tests/score-guard-keeps-mark.test.js. */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const CID = 'guarded-class';
const STUDENTS = ['s1', 's2', 's3', 's4', 's5', 's6'];
const marks = (students, each) =>
  Object.fromEntries(
    students.map(sid => [
      sid,
      Array.from({ length: each }, (_, i) => ({ id: sid + i, assessmentId: 'a' + i, tagId: 't', score: 3 })),
    ]),
  );
let said;
let before;

beforeEach(() => {
  before = globalThis.showSyncToast;
  said = [];
  globalThis.showSyncToast = (message, kind) => said.push([message, kind]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear();
  localStorage.setItem('gb-demo-mode', '1');
  _cache.students[CID] = STUDENTS.map(id => ({ id, firstName: 'Sam', lastName: 'Lee' }));
  _cache.assessments[CID] = [0, 1, 2, 3].map(i => ({ id: 'a' + i, title: 'Piece ' + i, tagIds: ['t'] }));
  localStorage.setItem('gb-scores-' + CID, JSON.stringify(marks(STUDENTS, 4)));
});
afterEach(() => {
  globalThis.showSyncToast = before;
  vi.restoreAllMocks();
  localStorage.clear();
});

it.each([
  ['most students are missing', marks(STUDENTS.slice(0, 1), 4)],
  ['most marks are missing', marks(STUDENTS, 1)],
])('says a save was blocked when %s', (_, kept) => {
  saveScores(CID, kept);
  expect(said).toEqual([['Score save blocked — data loss prevented', 'error']]);
});

it('says nothing for an ordinary save', () => {
  saveScores(CID, marks(STUDENTS, 4));
  expect(said).toEqual([]);
});
