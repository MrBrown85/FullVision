/**
 * The IE deadline is withheld until a date is picked (Colin, Nov 2). Generate never drafts a Deadline sentence while
 * ie_deadline is empty, no "[date]" reaches the comment, and verify() drops a deadline sentence without a real date.
 */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The deadlines below fall in this school year: today is pinned to
// November 1, 2026 (a saved deadline that has passed counts as none).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-01T19:00:00Z'));
});
afterAll(() => vi.useRealTimers());

// A class of its own per seed.
let CID = 'course-ie-deadline';
let runs = 0;
const TERM = 'term-1';
const NOOR = { id: 'stu-noor', firstName: 'Noor', lastName: 'Khan', pronouns: 'she/her' };
const MAYA = { id: 'stu-maya', firstName: 'Maya', lastName: 'Lopez', pronouns: 'she/her' };
const section = (id, tagId, name) => ({ id, name, shortName: name, tags: [{ id: tagId, label: name }] });

/* History 12, a Letter class: Noor has marks on three of eight tasks. */
function seed() {
  CID = 'course-ie-deadline-' + ++runs;
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
  _cache.students[CID] = [Object.assign({ designations: [] }, NOOR), Object.assign({ designations: [] }, MAYA)];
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
  clearProfCache();
}
const student = () => getStudents(CID).find(s => s.id === NOOR.id);
const factsNow = () => CommentBank.facts(CID, student(), TERM);
const rate = data => upsertTermRating(CID, NOOR.id, TERM, data);
const draftNow = seedN => CommentBank.draft(CommentBank.context(factsNow(), {}), { seed: seedN || 1, quiet: true });
const stepText = (d, step) => (d.sentences.find(x => x.step === step) || {}).text || '';
const DEADLINE_IDS = COMMENT_BANK.sentences.filter(s => s.group === 'IE Deadline').map(s => s.id);

beforeEach(() => localStorage.clear());
afterEach(() => {
  delete COURSES[CID];
  clearProfCache();
});

describe('Generate withholds the deadline until a date is picked', () => {
  it('drafts no Deadline sentence and no [date] while ie_deadline is empty, in any seed', () => {
    seed();
    rate({ reportingBasis: 'ie' });
    for (let n = 1; n <= 8; n++) {
      const d = draftNow(n);
      expect(
        d.sentences.some(x => x.step === 'ieDeadline'),
        'seed ' + n,
      ).toBe(false);
      expect(
        d.ids.filter(id => DEADLINE_IDS.indexOf(id) >= 0),
        'seed ' + n,
      ).toEqual([]);
      expect(d.text, 'seed ' + n).not.toContain('[date]');
      expect(d.replaced, 'seed ' + n).toEqual([]);
    }
    // The Required part has no sentence until then.
    const parts = CommentBank.requiredParts(CommentBank.context(factsNow(), {}));
    expect(parts.find(p => p.key === 'ieDeadline')).toMatchObject({ id: null, text: '' });
  });

  it('with a date picked, drafts the Deadline sentence between the Plan and the Meeting', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    for (let n = 1; n <= 4; n++) {
      const d = draftNow(n);
      const steps = d.sentences.map(x => x.step);
      expect(stepText(d, 'ieDeadline'), 'seed ' + n).toContain('December 18');
      expect(steps.indexOf('ieDeadline'), 'seed ' + n).toBe(steps.indexOf('iePlan') + 1);
      expect(steps.indexOf('ieDeadline'), 'seed ' + n).toBeLessThan(steps.indexOf('ieMeeting'));
    }
  });

  it('verify drops a deadline sentence once the date is cleared, with no stand-in', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    const d = draftNow(1);
    rate({ reportingBasis: 'ie', ieDeadline: null });
    const v = CommentBank.verify(d, factsNow(), {});
    expect(v.sentences.some(x => x.step === 'ieDeadline')).toBe(false);
    expect(v.text).not.toContain('December 18');
    expect(v.replaced).toEqual([expect.objectContaining({ failed: expect.arrayContaining(['deadline']), by: null })]);
  });
});
