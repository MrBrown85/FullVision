/**
 * An IE comment on little marked work (CommentBank): it never says the student hands work in on time from the record
 * alone, only when the teacher rated Completes Work. And a comment whose deadline still stands is left as it was.
 */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { readSavedComment } from '../data-api/commentSaved.ts';
import { countRated, ratingOf } from '../features/reporting/model/habits.ts';

// A class of its own per seed.
let CID = 'course-ie-goals-fix';
let runs = 0;
const TERM = 'term-1';
const NOOR = { id: 'stu-noor', firstName: 'Noor', lastName: 'Khan', pronouns: 'she/her' };
const MAYA = { id: 'stu-maya', firstName: 'Maya', lastName: 'Lopez', pronouns: 'she/her' };
const section = (id, tagId, name) => ({ id, name, shortName: name, tags: [{ id: tagId, label: name }] });

/* History 12, a Letter class: Noor (ELL) has marks on three of eight tasks
   and nothing marked missing; Maya has all eight. */
function seed() {
  CID = 'course-ie-goals-fix-' + ++runs;
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
  _cache.students[CID] = [Object.assign({ designations: ['ELL'] }, NOOR), Object.assign({ designations: [] }, MAYA)];
  _cache.learningMaps[CID] = {
    sections: [section('sec-1', 't1', 'Cause and Consequence'), section('sec-2', 't2', 'Evidence')],
  };
  _cache.categories[CID] = [];
  _cache.assessments[CID] = Array.from({ length: 8 }, (_, i) => ({
    id: 'a' + i,
    title: 'Task ' + (i + 1),
    scoreMode: 'proficiency',
    tagIds: [i % 2 ? 't2' : 't1'],
    type: 'summative',
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  }));
  const row = i => ({
    assessmentId: 'a' + i,
    tagId: i % 2 ? 't2' : 't1',
    score: 3,
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  });
  _cache.scores[CID] = { [NOOR.id]: [0, 1, 2].map(row), [MAYA.id]: [0, 1, 2, 3, 4, 5, 6, 7].map(row) };
  _cache.statuses[CID] = {};
  _cache.overrides[CID] = {};
  _cache.courseConfigs[CID] = {};
  _cache.observations[CID] = {};
  _cache.reflections[CID] = {};
  _cache.termRatings[CID] = {};
  _cache.reportConfig[CID] = null;
  localStorage.removeItem('gb-report-config-' + CID);
  clearProfCache();
}
const student = () => getStudents(CID).find(s => s.id === NOOR.id);
const factsNow = () => CommentBank.facts(CID, student(), TERM);
const rate = data => upsertTermRating(CID, NOOR.id, TERM, data);
const draftNow = (seedN, picks) =>
  CommentBank.draft(CommentBank.context(factsNow(), picks || {}), { seed: seedN || 1, quiet: true });

beforeAll(async () => {
  await loadCommentEngine();
  // Today is November 1, 2026: the school year runs to June 30, 2027.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-01T19:00:00Z'));
});
afterAll(() => vi.useRealTimers());
beforeEach(() => localStorage.clear());
afterEach(() => {
  delete COURSES[CID];
  clearProfCache();
});

describe('A saved deadline that stands', () => {
  const STALE_SENTENCE = d => `Work submitted by ${d} can replace this IE with a grade.`;
  const comment = d =>
    [
      'Noor’s mark this term is IE, which means there is not yet enough evidence for a letter grade.',
      STALE_SENTENCE(d),
      'Please contact me so we can talk about this plan together.',
    ].join(' ');

  it('withDeadline leaves a comment alone while the date stands', () => {
    const t = comment('December 18');
    expect(CommentBank.withDeadline(t, '2026-12-18')).toBe(t);
    expect(CommentBank.withDeadline(t, '2026-12-18', true)).toBe(t);
    // A date elsewhere, in a sentence that is not about the IE, stays.
    const other = 'Noor presented on October 15. ' + STALE_SENTENCE('October 15');
    expect(CommentBank.withDeadline(other, '2026-10-15', false)).toBe('Noor presented on October 15.');
  });
});

describe('Completes Work on a thin IE comment', () => {
  // The sentences that say the student completes work on time: matched on
  // Completes Work at Consistently, or naming it as a strength.
  const onTime = d =>
    d.sentences.filter((x, i) => {
      const pv = d.provenance[i] || {};
      if ((pv.values || {})['when.completes'] === 4) return true;
      return ['habitStrengths', 'strongHabits', 'habitsExcellent'].some(k =>
        ((pv.sources || {})[k] || [])
          .concat(k === 'habitsExcellent' && (pv.values || {})[k] ? ['habit:completes'] : [])
          .includes('habit:completes'),
      );
    });

  it('is never filled from the record while work has no mark yet: no on-time claim', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    const f = factsNow();
    expect(CommentBank.ieProblemOf(f)).toBe('marks');
    // The record is all handed in, but nothing is rated from it (Nov 4).
    expect(f.record.handed).toBe(f.record.total);
    expect(CommentBank.effectiveHabits(undefined, f.record, f)).toEqual({});
    expect(CommentBank.context(f, {})._habits).toEqual({});
    for (let n = 1; n <= 6; n++) expect(onTime(draftNow(n)), 'seed ' + n).toEqual([]);
    // Write Comments' habits match: nothing rated, nothing from the record.
    const saved = readSavedComment({ classId: CID, studentId: NOOR.id, report: 1 });
    expect(saved.basis).toBe('ie');
    expect([ratingOf({ saved }, 'completes'), countRated({ saved })]).toEqual([0, 0]);
  });

  it('the teacher’s own rating still prints', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    const ctx = CommentBank.context(factsNow(), { habits: { completes: 4 } });
    expect(ctx._habits).toEqual({ completes: 4 });
  });

  it('verify() rejects an on-time claim once only the record could back it', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    // Drafted while the teacher had Completes Work at Consistently.
    const rated = { habits: { completes: 4 } };
    const d = [...Array(12).keys()].map(n => draftNow(n + 1, rated)).find(x => onTime(x).length);
    expect(d, 'a draft that says on time').toBeTruthy();
    expect(CommentBank.verify(d, factsNow(), rated).replaced).toEqual([]);
    // The rating taken away: the record, with work unmarked, cannot say it.
    const v = CommentBank.verify(d, factsNow(), {});
    expect(onTime(v)).toEqual([]);
    const ids = onTime(d).map(x => x.id);
    const failed = v.replaced.filter(r => ids.indexOf(r.sentenceId) >= 0);
    expect(failed.length).toBe(ids.length);
    failed.forEach(r => expect(r.failed).toContain('habits'));
  });
});
