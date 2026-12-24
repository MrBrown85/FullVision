/**
 * The new Class Settings' Class Actions (features/class-settings/model/actions.ts, data-api/classActions.ts, backup.ts)
 * against today's (teacher/cm-class-actions.ts, cm-other-classes.ts). It goes when the old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { classBackup } from '../data-api/backup.ts';
import { duplicateClass, setArchived } from '../data-api/classActions.ts';
import { askDuplicate, readClassMenu } from '../features/class-settings/model/actions.ts';
import { seedClass, madeUpClass } from './helpers/class-with-grades.js';
import * as fc from 'fast-check';

const CID = 'c1';
const kept = { URL: globalThis.URL, isDemoMode: window.isDemoMode };

beforeEach(async () => {
  window.isDemoMode = () => true; // no server: a signed-in teacher needs a connection for these
  localStorage.clear();
  saveCourses({});
  const [made] = await fc.sample(madeUpClass, { numRuns: 1, seed: 7 });
  seedClass(CID, { ...made, size: 6, terms: 'under way' });
  Object.assign(COURSES[CID], {
    name: 'Philosophy <12>',
    block: 'A',
    description: 'Room 204',
    lateWorkPolicy: 'A week.',
    curriculumTags: ['PHIL12'],
  });
  Object.assign(_cache.courseConfigs[CID], {
    student_page_enabled: true,
    return_grades: 'on_return',
    levelOrder: 'desc',
  });
  saveCourses({ ...COURSES, c2: { id: 'c2', name: 'Science 8' } });
  setActiveCourse(CID);
  globalThis.document = parseHTML('<!DOCTYPE html><html><body><div id="main"></div></body></html>').document;
  DashClassManager.resetState();
  DashClassManager.configure({ activeCourse: CID, onRender() {}, onCourseChange() {} });
});
afterEach(() => {
  globalThis.URL = kept.URL;
  window.isDemoMode = kept.isDemoMode;
  vi.restoreAllMocks();
});

const said = el => el?.textContent.replace(/\s+/g, ' ').trim();

/** Everything a class holds that a copy takes, by what it says and not by its ids. */
function copied(cid) {
  const { __pendingLocalId, id, ...row } = COURSES[cid];
  const { reportingTerms, ...settings } = getCourseConfig(cid);
  const map = getLearningMap(cid);
  const nameOf = (rows, wanted) => rows?.find(each => each.id === wanted)?.name;
  return {
    row,
    settings,
    terms: reportingTerms,
    categories: getCategories(cid).map(({ id: _, ...category }) => category),
    subjects: map.subjects.map(({ name }) => name),
    folders: map.competencyGroups.map(({ name }) => name),
    sections: map.sections.map(({ name, subject, groupId, tags }) => [
      name,
      nameOf(map.subjects, subject),
      nameOf(map.competencyGroups, groupId),
      tags.map(({ label, code }) => [label, code]),
    ]),
    students: getStudents(cid).length,
    assessments: getAssessments(cid).length,
    rubrics: getRubrics(cid).length,
  };
}
const idsIn = cid => {
  const { subjects, competencyGroups, sections } = getLearningMap(cid);
  return [...subjects, ...competencyGroups, ...sections, ...sections.flatMap(({ tags }) => tags)].map(({ id }) => id);
};

it.each(['B', '', 'Lunch club'])('copies what today’s Duplicate does, with the block “%s” (P9-P13)', async block => {
  const before = Object.keys(COURSES);
  CmClassActions._cmDuplicateCourse(CID, block);
  const todays = Object.keys(COURSES).find(id => !before.includes(id));
  const { classId, why } = await duplicateClass(CID, block);
  expect(why).toBeNull();
  const [new_, old] = [copied(classId), copied(todays)];
  // The one difference (docs/plans/class-settings-parity.md, "Bugs today, not to copy"): today's drops these two.
  expect(old.row).toMatchObject({ lateWorkPolicy: null });
  expect(old.row.curriculumTags).toBeUndefined();
  expect(new_).toEqual({ ...old, row: { ...old.row, lateWorkPolicy: 'A week.', curriculumTags: ['PHIL12'] } });
  expect(new_).toMatchObject({ students: 0, assessments: 0, rubrics: 0, terms: undefined });
  expect(new_.settings).toMatchObject({ return_grades: 'on_return' });
  expect(new_.settings.student_page_enabled).toBeUndefined();
  expect(idsIn(classId).filter(id => idsIn(CID).includes(id))).toEqual([]);
});

it('asks for the block in today’s words (P9)', () => {
  CmClassActions.cmDuplicateCourse(CID);
  const card = document.querySelector('.cm-dup-card');
  const { title, words, blockLabel, blocks, yes } = askDuplicate(CID);
  expect([title, words, blockLabel, yes]).toEqual([
    said(card.querySelector('.confirm-title')),
    said(card.querySelector('.confirm-message')),
    said(card.querySelector('.cm-label')),
    said(card.querySelector('.confirm-ok')),
  ]);
  expect(blocks.map(({ name }) => name)).toEqual([...card.querySelectorAll('.seg-btn')].map(said));
  expect(askDuplicate('nobody’s')).toBeNull();
});

it('archives and unarchives as today’s page does, and opens the next class in use (P5-P7)', async () => {
  const after = async act => {
    saveCourses({ [CID]: COURSES[CID], c2: COURSES.c2 });
    updateCourse(CID, { archived: false });
    setActiveCourse(CID);
    await act();
    return [isCourseArchived(CID), getActiveCourse(), getStudents(CID).length];
  };
  const today = await after(() => CmClassActions.cmToggleArchive(CID));
  expect(await after(() => setArchived(CID, true))).toEqual(today);
  expect(today.slice(0, 2)).toEqual([true, 'c2']);
  expect(readClassMenu(CID).actions.map(({ id }) => id)).toContain('delete');
  expect(await setArchived(CID, false)).toBe(true);
  expect(isCourseArchived(CID)).toBe(false);
  expect(await setArchived('nobody’s', true)).toBe(false);
});

it('saves the same backup file as today’s page', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-23T18:00:00Z'), toFake: ['Date'] });
  let blob;
  const link = { click() {} };
  globalThis.URL = { createObjectURL: made => ((blob = made), 'blob:x') };
  vi.spyOn(document, 'createElement').mockReturnValue(link);
  CmClassActions.cmDownloadBackup(CID);
  const { name, text } = await classBackup(CID);
  vi.useRealTimers();
  expect(name).toBe(link.download);
  expect(text).toBe(await blob.text());
  expect(JSON.parse(text).students).toHaveLength(6);
  const loaded = isClassLoaded;
  isClassLoaded = () => false;
  expect(await classBackup(CID)).toBeNull();
  isClassLoaded = loaded;
});
