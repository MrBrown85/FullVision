/**
 * Every delete of the rebuilt Assignments page, on Demo Mode's Science 8 (data-api/recentlyDeleted.ts, workOrder.ts,
 * rubricDelete.ts): the whole class is read before and after, and nothing may differ but what the delete is for. A delete
 * that takes too much is the worst fault there is. What is sent to the server for each is today's, pinned in
 * tests/pin-gradebook-writes.test.js and tests/data-rubrics-v2-sync.test.js.
 */
import './setup.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { deleteForever, deleteWork, readDeleted, restoreDeleted, restoreRubric } from '../data-api/recentlyDeleted.ts';
import { deleteRubric } from '../data-api/rubricDelete.ts';
import { undoChange } from '../data-api/undo.ts';
import { deleteModule } from '../data-api/workOrder.ts';
import { canonical, differences, FROZEN_AT, loadDemoClass, recordClass } from './helpers/golden-grades.js';

const wasDemo = window.isDemoMode;
let cid;

// Once in a file: each test goes on from the class as the last one left it.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  localStorage.clear();
  cid = loadDemoClass();
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

/** Everything the class holds. */
const whole = () =>
  structuredClone({
    assessments: getAssessments(cid),
    modules: getModules(cid),
    rubrics: getRubrics(cid),
    categories: getCategories(cid),
    students: getStudents(cid),
    scores: getScores(cid),
    statuses: getAssignmentStatuses(cid),
    checks: getRubricChecks(cid),
    prints: getRubricPrints(cid),
    returns: getGradeReturns(cid),
    dibels: getDibelsScores(cid),
    observations: getQuickObs(cid),
  });
const grades = () => canonical(recordClass(cid).record, '');

const isOn = (aid, key) => key.split(':').slice(1).join(':') === aid;
const without = (record, aid) => Object.fromEntries(Object.entries(record).filter(([key]) => !isOn(aid, key)));
const lists = (record, isKept) =>
  Object.fromEntries(
    Object.entries(record)
      .map(([sid, list]) => [sid, list.filter(isKept)])
      .filter(([, list]) => list.length),
  );
const linkedTo = aid => note => note?.assignmentContext?.assessmentId === aid;

/** The class with one assessment and all that is its own taken out, worked out here and not by the code under test. */
const lessWork = (was, aid) => ({
  ...was,
  assessments: was.assessments.filter(({ id }) => id !== aid),
  scores: lists(was.scores, entry => entry.assessmentId !== aid),
  statuses: without(was.statuses, aid),
  checks: without(was.checks, aid),
  prints: without(was.prints, aid),
  returns: Object.fromEntries(Object.entries(was.returns).filter(([id]) => id !== aid)),
  dibels: without(was.dibels, aid),
  observations: lists(was.observations, note => !linkedTo(aid)(note)),
});
/** A student left with an empty list holds what one with none does. */
const tidy = held => ({
  ...held,
  scores: lists(held.scores, () => true),
  observations: lists(held.observations, () => true),
});

/** One with scores, a status and an observation linked to it, beside others that have the same. */
function markedWork() {
  const scored = aid => Object.values(getScores(cid)).some(list => list.some(entry => entry.assessmentId === aid));
  const [first, second] = getAssessments(cid)
    .filter(({ id, rubricId }) => rubricId && scored(id))
    .map(({ id }) => id);
  const notes = structuredClone(getQuickObs(cid));
  const [one, two] = getStudents(cid).map(({ id }) => id);
  const note = (name, aid) => ({
    id: `${name}|${first}`,
    text: 'Kept asking why.',
    assignmentContext: aid && { assessmentId: aid },
  });
  notes[one] = [...(notes[one] ?? []), note('on-first', first), note('on-second', second), note('on-none', null)];
  notes[two] = [...(notes[two] ?? []), note('on-first-too', first)];
  saveQuickObs(cid, notes);
  setAssignmentStatus(cid, two, first, 'LATE');
  setAssignmentStatus(cid, two, second, 'LATE');
  setRubricPrints(cid, first, [{ sid: one, hash: 'a', at: FROZEN_AT }]);
  setRubricPrints(cid, second, [{ sid: one, hash: 'b', at: FROZEN_AT }]);
  return first;
}

it('deleting an assessment takes it, its marks and its linked observations, and nothing else (N23 J7)', () => {
  const aid = markedWork();
  const was = whole();
  expect(deleteWork(cid, aid)).not.toBeNull();
  expect(tidy(whole())).toEqual(tidy(lessWork(was, aid)));
  const left = Object.values(getQuickObs(cid)).flat();
  expect(left.some(linkedTo(aid))).toBe(false);
  expect(left.map(({ id }) => id)).toEqual(expect.arrayContaining([`on-second|${aid}`, `on-none|${aid}`]));
});

/** In one order, for lists that keep none. */
const inOrder = held => {
  const sorted = (record, by) =>
    Object.fromEntries(Object.entries(record).map(([sid, list]) => [sid, [...list].sort(by)]));
  const { scores, observations, checks, ...rest } = tidy(held);
  return {
    ...rest,
    scores: sorted(scores, (a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    observations: sorted(observations, (a, b) => String(a.id).localeCompare(String(b.id))),
    checks: sorted(checks),
  };
};

it('Undo, and Restore from the list, put back all of it, with every student’s grade as it was (N25 N26 J7)', async () => {
  const aid = markedWork();
  const [was, before] = [whole(), grades()];
  const change = deleteWork(cid, aid);
  expect(differences(before, grades()).length).toBeGreaterThan(0);
  undoChange(change);
  expect(differences(before, grades())).toEqual([]);
  expect(inOrder(whole())).toEqual(inOrder(was));
  deleteWork(cid, aid);
  expect(await restoreDeleted(cid, aid)).toBe(true);
  expect(inOrder(whole())).toEqual(inOrder(was));
  expect(differences(before, grades())).toEqual([]);
});

it('Delete Forever takes only the one chosen from the list, and the class stays as it is (N28)', async () => {
  const aid = markedWork();
  const other = getAssessments(cid).find(({ id }) => id !== aid).id;
  deleteWork(cid, aid);
  deleteWork(cid, other);
  const was = whole();
  const [newest, older] = await readDeleted(cid);
  expect([newest.id, older.id]).toEqual([other, aid]);
  await deleteForever(cid, older);
  expect(whole()).toEqual(was);
  const left = (await readDeleted(cid)).map(({ id }) => id);
  expect(left).toContain(other);
  expect(left).not.toContain(aid);
  expect(await restoreDeleted(cid, aid)).toBe(false);
  expect(await restoreDeleted(cid, other)).toBe(true);
});

it('deleting a module keeps all of its work, which moves out of it, and moves no grade (F12)', () => {
  const [gone] = getModules(cid);
  const [was, before] = [whole(), grades()];
  expect(was.assessments.some(({ moduleId }) => moduleId === gone.id)).toBe(true);
  deleteModule(cid, gone.id);
  const assessments = was.assessments.map(({ moduleId, ...rest }) =>
    moduleId && moduleId !== gone.id ? { ...rest, moduleId } : rest,
  );
  expect(whole()).toEqual({ ...was, modules: was.modules.filter(({ id }) => id !== gone.id), assessments });
  expect(differences(before, grades())).toEqual([]);
});

it('restoring an assessment brings back its rubric when that was deleted after it, with every score', async () => {
  const aid = markedWork();
  const { rubricId } = getAssessments(cid).find(({ id }) => id === aid);
  const [was, before] = [whole(), grades()];
  deleteWork(cid, aid);
  deleteRubric(cid, rubricId);
  expect((await readDeleted(cid)).map(({ id, isNeeded }) => [id, isNeeded])).toEqual(
    expect.arrayContaining([
      [rubricId, true],
      [aid, false],
    ]),
  );
  await restoreDeleted(cid, aid);
  expect(inOrder(whole())).toEqual(inOrder(was));
  expect(differences(before, grades())).toEqual([]);
  expect((await readDeleted(cid)).some(({ id }) => id === rubricId)).toBe(false);
});

it('a deleted rubric’s own Restore puts back its assessments, scores and grades', async () => {
  const aid = markedWork();
  const { rubricId } = getAssessments(cid).find(({ id }) => id === aid);
  const [was, before] = [whole(), grades()];
  deleteRubric(cid, rubricId);
  expect(differences(before, grades()).length).toBeGreaterThan(0);
  expect(await restoreRubric(cid, rubricId)).toBe(true);
  expect(inOrder(whole())).toEqual(inOrder(was));
  expect(differences(before, grades())).toEqual([]);
});

it('a rubric past its 30 days stays while an assessment there needs it, and goes after its Delete Forever', async () => {
  const aid = markedWork();
  const { rubricId } = getAssessments(cid).find(({ id }) => id === aid);
  deleteRubric(cid, rubricId);
  await restoreRubric(cid, rubricId);
  deleteWork(cid, aid);
  deleteRubric(cid, rubricId);
  const key = `gb-deleted-rubrics-${cid}`;
  const held = JSON.parse(localStorage.getItem(key));
  localStorage.setItem(key, JSON.stringify(held.map(each => ({ ...each, at: each.at - 31 * 864e5 }))));
  const there = async () => (await readDeleted(cid)).find(({ id }) => id === rubricId);
  expect(await there()).toMatchObject({ kind: 'rubric', isNeeded: true });
  // Earlier tests left others there that may be on it too.
  for (const row of (await readDeleted(cid)).filter(({ kind }) => kind === 'work')) await deleteForever(cid, row);
  expect(await there()).toBeUndefined();
  expect(localStorage.getItem(key)).toBeNull();
});

it('deleting a rubric takes it and its link from each assessment, which stay with every other mark (O24)', () => {
  const aid = markedWork();
  const { rubricId } = getAssessments(cid).find(({ id }) => id === aid);
  const was = whole();
  const ids = was.students.map(({ id }) => id);
  const levels = () => was.assessments.map(({ id }) => ids.map(sid => getAssessmentOverallScore(cid, sid, id)));
  const before = levels();
  deleteRubric(cid, rubricId);
  const assessments = was.assessments.map(({ rubricId: own, ...rest }) =>
    own && own !== rubricId ? { ...rest, rubricId: own } : rest,
  );
  const now = whole();
  expect(now.rubrics).toEqual(was.rubrics.filter(({ id }) => id !== rubricId));
  expect(now.assessments).toEqual(assessments);
  const users = was.assessments.filter(each => each.rubricId === rubricId).map(({ id }) => id);
  const rest = held => lists(held.scores, entry => !users.includes(entry.assessmentId));
  expect(rest(now)).toEqual(rest(was));
  const { rubrics: _r, assessments: _a, scores: _s, ...others } = was;
  expect(now).toMatchObject(others);
  // Its levels count for nothing any more. No other work's grade moves.
  const uses = was.assessments.map(({ id }) => users.includes(id));
  expect(levels()).toEqual(before.map((row, at) => (uses[at] ? row.map(level => (level === 0 ? 0 : null)) : row)));
  expect(before.some((row, at) => uses[at] && row.some(level => level > 0))).toBe(true);
});
