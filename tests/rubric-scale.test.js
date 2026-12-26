// A rubric's own level columns (shared/rubric-scale.ts): how a column is
// stored and read back, and the editor's insert and remove.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';

const R = window.RubricScale;

describe('RubricScale', () => {
  it('stores each six-point score as the council mapped it, and reads it back', () => {
    const r = R.fromTemplate('composition');
    const stored = [1, 2, 3, 4, 5, 6].map(k => R.toStored(r, k));
    expect(stored).toEqual([
      { level: 1, mod: 0 },
      { level: 1, mod: 1 },
      { level: 2, mod: 0 },
      { level: 3, mod: 0 },
      { level: 3, mod: 1 },
      { level: 4, mod: 0 },
    ]);
    stored.forEach((s, i) => expect(R.fromStored(r, s.level, s.mod)).toBe(i + 1));
    // A pair set elsewhere reads as the nearest column, ties to the lower.
    expect(R.fromStored(r, 4, -1)).toBe(5);
    expect(R.label(r, 4)).toBe('4 Competent');
  });

  it('a rubric with no columns of its own has the four levels', () => {
    expect(R.has({ criteria: [] })).toBe(false);
    expect(R.keys({}, [4, 3, 2, 1])).toEqual([4, 3, 2, 1]);
  });

  it('a level below Emerging moves no other, and descriptors follow their column', () => {
    const d = { criteria: [{ levels: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' }, checks: [{ id: 'x', level: 2 }] }] };
    R.insertLevel(d, 0, 'Not Yet');
    expect(d.scale.map(c => c.name)).toEqual(['Not Yet', 'Emerging', 'Developing', 'Proficient', 'Extending']);
    expect(d.scale.map(c => [c.level, c.mod])).toEqual([
      [1, -1],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ]);
    expect(R.stepsFor(d, 1).map(st => st.text)).toEqual(['Emerging']);
    expect(d.criteria[0].levels).toEqual({ 2: 'a', 3: 'b', 4: 'c', 5: 'd' });
    expect(d.criteria[0].checks[0].level).toBe(3);
    R.removeLevel(d, 1);
    // Back to the four levels exactly: no columns of its own.
    expect(d.scale).toBe(null);
    expect(d.criteria[0].levels).toEqual({ 1: 'a', 2: 'b', 3: 'c', 4: 'd' });
  });

  it('a level above Extending: scores stay on Extending, the new level is kept, and both are full marks', () => {
    const [cid, sid, aid] = ['top-class', 's1', 'a1'];
    const rubric = { id: 'r1', name: 'Lab', criteria: [{ id: 'c1', name: 'Graph', tagIds: [], levels: {} }] };
    saveStudents(cid, [{ id: sid, firstName: 'Ada', lastName: 'Pupil' }]);
    saveRubrics(cid, [rubric]);
    saveAssessments(cid, [
      { id: aid, title: 'Lab', date: '2026-10-03', type: 'summative', tagIds: [], rubricId: 'r1' },
    ]);
    upsertScore(cid, sid, aid, 'c1', 4, '2026-10-03', 'summative', '', 0);
    const on = () => {
      const { score, mod } = getScores(cid)[sid].find(e => e.tagId === 'c1');
      return R.name(getRubricById(cid, 'r1'), R.fromStored(getRubricById(cid, 'r1'), score, mod));
    };
    const grade = () => getAssessmentOverallScore(cid, sid, aid);
    const own = structuredClone(rubric);
    R.insertLevel(own, 4, 'Superior');
    saveRubrics(cid, [own]);
    expect([on(), grade()]).toEqual(['Extending', 4]);

    const top = R.toStored(own, 5);
    upsertScore(cid, sid, aid, 'c1', top.level, '2026-10-03', 'summative', '', top.mod);
    saveRubricCriterionComment(cid, sid, aid, 'c1', 'Label the axes.');
    expect([on(), grade()]).toEqual(['Superior', 4]);
    // As the server sends it back.
    const piece = getAssessments(cid)[0];
    expect(_scoreEntryFromCanonical(cid, piece, 'c1', 4, '', 1).mod).toBe(1);
    expect(R.countsAs(own, 5)).toBe('Extending');
  });

  it('offers the English 12 guides in every ELA and Social Studies course in the bank', () => {
    const bank = JSON.parse(readFileSync('curriculum_by_course.json', 'utf-8'));
    const want = Object.keys(bank)
      .filter(k => ['English Language Arts', 'Social Studies'].includes(bank[k].subject))
      .sort();
    expect([...R.COURSE_TAGS].sort()).toEqual(want);
  });
});
