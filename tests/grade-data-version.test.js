/**
 * Grade caches clear by one rule (shared/calc.ts bumpGradeData): the data layer raises a version on every change to
 * grade data, and calc.js forgets what the change can have moved. No screen calls clearProfCache.
 *
 * - No grade moves: every student's studentGradeSummary in Demo Mode's class and in a signed-in-shaped class is the
 *   same read from warm caches, read after each cache was thrown away by hand, and read after a no-op save.
 * - A change with no clear call leaves no stale grade (fails on main: the cache served the old grade).
 * - One student's mark forgets that student's grades alone, counted by which kept results are still the same object.
 */
import './setup.js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, levelsOf, loadDemoClass, loadEvalClass, shownOf } from './helpers/golden-grades.js';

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
    // Class Settings' preview swaps the caches out and back (teacher/calc-scale.ts) before any grade is read again.
    _swapProfCaches(_swapProfCaches());
    const after = summaries(cid);
    clearProfCache();
    expect(after).toEqual(summaries(cid));
    expect(after).not.toEqual(before);
  });

  it("one student's mark works out only that student's grades again", () => {
    const cid = demoCid;
    const [one, other] = getStudents(cid).map(s => s.id);
    const work = getAssessments(cid).find(a => a.scoreMode !== 'points' && (a.tagIds || []).length && !a.rubricId);
    const col = { assessment: work };
    const kept = sid => [getCourseLetterData(cid, sid), columnCountedValue(cid, sid, col)];
    const mark = level => upsertScore(cid, one, work.id, work.tagIds[0], level, work.date, 'summative', '');
    mark(2); // the first save in a quarter hour forgets every grade
    const [mine, theirs] = [kept(one), kept(other)];
    mark(4);
    kept(one).forEach((now, i) => expect(now).not.toBe(mine[i]));
    kept(other).forEach((now, i) => expect(now).toBe(theirs[i]));
  });

  it('the first save after a course ends turns every IE to F, not only the student marked', () => {
    const cid = demoCid;
    const [one, other] = getStudents(cid).map(s => s.id);
    const lowered = structuredClone(getScores(cid));
    Object.values(lowered).forEach(list => list.forEach(e => e.score && (e.score = 1)));
    saveScores(cid, lowered);
    const courses = loadCourses();
    courses[cid].gradingSystem = 'letter';
    saveCourses(courses);
    const terms = [{ ordinal: 1, label: 'T1', starts_on: '2026-09-01', ends_on: '2026-11-10' }];
    const scale = { boundaries: DEFAULT_GRADING_SCALE.boundaries };
    saveCourseConfig(cid, { ...getCourseConfig(cid), reportingTerms: terms, gradingScale: scale });
    vi.setSystemTime(new Date('2026-11-09T18:00:00Z'));
    setAssignmentStatus(cid, one, getAssessments(cid)[0].id, 'LATE');
    expect(getCourseLetterData(cid, other).S).toBe('IE');
    vi.setSystemTime(new Date('2026-11-10T18:00:00Z'));
    setAssignmentStatus(cid, one, getAssessments(cid)[0].id, null);
    expect(getCourseLetterData(cid, other).S).toBe('F');
  });

  // A returned points mark whose working entries are gone takes its competencies from another student's mark.
  it("returned-only grades follow another student's mark", () => {
    const cid = demoCid;
    const [one, other] = getStudents(cid).map(s => s.id);
    const work = getAssessments(cid).find(a => a.scoreMode === 'points');
    work.tagIds = getAllTags(cid)
      .slice(0, 2)
      .map(t => t.id);
    saveAssessments(cid, getAssessments(cid));
    saveCourseConfig(cid, { ...getCourseConfig(cid), student_page_enabled: true, return_grades: 'on_return' });
    const cleared = structuredClone(getScores(cid));
    Object.keys(cleared).forEach(sid => (cleared[sid] = cleared[sid].filter(e => e.assessmentId !== work.id)));
    saveScores(cid, cleared);
    setPointsScore(cid, other, work.id, 5);
    returnGrades(cid, work.id, [other]);
    setPointsScore(cid, other, work.id, null);
    const read = () => withReturnedOnly(() => work.tagIds.map(t => getTagScores(cid, other, t).length));
    const before = read();
    upsertScore(cid, one, work.id, work.tagIds[1], 3, work.date, 'summative', '');
    const after = read();
    clearProfCache();
    expect(after).toEqual(read());
    expect(after).not.toEqual(before);
  });

  it('after each of many mixed edits, every grade is what working it out from nothing gives', () => {
    const cid = demoCid;
    const sids = getStudents(cid)
      .slice(0, 4)
      .map(s => s.id);
    let seed = 7;
    const pick = list => list[(seed = (seed * 1664525 + 1013904223) >>> 0) % list.length];
    const all = () => sids.map(sid => [levelsOf(cid, sid, true), shownOf(cid, sid)]);
    for (let i = 0; i < 40; i++) {
      const [sid, a] = [pick(sids), pick(getAssessments(cid))];
      const rubric = getRubrics(cid).find(r => r.id === a.rubricId);
      const key = pick(rubric ? rubric.criteria.map(c => c.id) : a.tagIds.length ? a.tagIds : ['overall']);
      pick([
        () => upsertScore(cid, sid, a.id, key, pick([0, 1, 2, 3, 4]), a.date, 'summative', '', pick([-1, 0, 1])),
        () => a.scoreMode === 'points' && setPointsScore(cid, sid, a.id, pick([null, 0, 3, 7])),
        () => setAssignmentStatus(cid, sid, a.id, pick(['NS', 'EXC', 'LATE', null])),
        () => saveScoreComment(cid, sid, a.id, 'Note ' + i),
        () => setSectionOverride(cid, sid, pick(getSections(cid)).id, pick([0, 2, 4]), 'Seen in class'),
        () => ((a.weight = pick([1, 2, 3])), saveAssessments(cid, getAssessments(cid))),
      ])();
      const kept = all();
      clearProfCache();
      expect(kept, `edit ${i}`).toEqual(all());
      all();
    }
  });
});
