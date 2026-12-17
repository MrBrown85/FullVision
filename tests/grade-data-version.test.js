/**
 * Grade caches clear by one rule (shared/calc.js bumpGradeData): the data layer raises a version on every change to
 * grade data, and calc.js throws its caches away when the version moved. No screen calls clearProfCache.
 *
 * - No grade moves: every student's studentGradeSummary in Demo Mode's class and in a signed-in-shaped class is the
 *   same read from warm caches, read after each cache was thrown away by hand, and read after a no-op save.
 * - A change with no clear call leaves no stale grade (fails on main: the cache served the old grade).
 */
import './setup.js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass, loadEvalClass } from './helpers/golden-grades.js';

const summaries = cid => Object.fromEntries(getStudents(cid).map(s => [s.id, studentGradeSummary(cid, s.id).text]));

// Demo Mode's seed loads once per file; each change below is put back after its test.
let demoCid;
let kept;
describe('grade data version', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
    demoCid = loadDemoClass();
  });
  beforeEach(() => {
    kept = {
      scores: structuredClone(getScores(demoCid)),
      config: structuredClone(getCourseConfig(demoCid)),
      courses: structuredClone(loadCourses()),
    };
  });
  afterEach(() => {
    saveScores(demoCid, kept.scores);
    saveCourseConfig(demoCid, kept.config);
    saveCourses(kept.courses);
  });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FROZEN_AT));
  });

  it.each([
    ['Demo Mode’s class', () => demoCid],
    ['a signed-in-shaped class', loadEvalClass],
  ])('%s: every grade is the same warm, thrown away by hand, and after a save that changes nothing', (_, load) => {
    const cid = load();
    clearProfCache();
    const fresh = summaries(cid);
    expect(Object.keys(fresh).length).toBeGreaterThan(0);
    expect(summaries(cid)).toEqual(fresh); // warm caches
    saveScores(cid, getScores(cid)); // a write that changes no grade
    expect(summaries(cid)).toEqual(fresh);
    saveAssessments(cid, getAssessments(cid));
    saveCategories(cid, getCategories(cid));
    expect(summaries(cid)).toEqual(fresh);
  });

  it('a score change with no clear call shows its new grade', () => {
    const cid = demoCid;
    clearProfCache();
    const sid = getStudents(cid)[0].id;
    const before = studentGradeSummary(cid, sid).text;
    const scores = getScores(cid);
    scores[sid] = (scores[sid] || []).map(e => Object.assign({}, e, { score: e.score ? 1 : e.score }));
    saveScores(cid, scores);
    const after = studentGradeSummary(cid, sid).text;
    clearProfCache();
    expect(after).toBe(studentGradeSummary(cid, sid).text);
    expect(after).not.toBe(before);
  });

  it('a class setting change with no clear call shows its new grades', () => {
    const cid = demoCid;
    clearProfCache();
    const before = summaries(cid);
    const courses = loadCourses();
    courses[cid].calcMethod = 'highest';
    saveCourses(courses);
    const after = summaries(cid);
    clearProfCache();
    expect(after).toEqual(summaries(cid));
    expect(after).not.toEqual(before);
  });

  it('scores arriving from the server (a bundle load) with no clear call show their new grades', () => {
    const cid = demoCid;
    clearProfCache();
    const before = summaries(cid);
    const lowered = structuredClone(getScores(cid));
    Object.keys(lowered).forEach(sid => lowered[sid].forEach(e => e.score && (e.score = 1)));
    _persistLoadedField(cid, 'scores', lowered);
    const after = summaries(cid);
    clearProfCache();
    expect(after).toEqual(summaries(cid));
    expect(after).not.toEqual(before);
  });

  it('a scale preview run right after a score change does not bring the old grades back', () => {
    const cid = demoCid;
    clearProfCache();
    const before = summaries(cid);
    const lowered = structuredClone(getScores(cid));
    Object.keys(lowered).forEach(sid => lowered[sid].forEach(e => e.score && (e.score = 1)));
    saveScores(cid, lowered);
    // Class Settings' preview swaps the caches out and back (teacher/calc-scale.js) before any grade is read again.
    _swapProfCaches(_swapProfCaches());
    const after = summaries(cid);
    clearProfCache();
    expect(after).toEqual(summaries(cid));
    expect(after).not.toEqual(before);
  });
});
