/**
 * Recently Deleted (docs/decisions/2026-12-17-recently-deleted.md), in Demo Mode's Science 8: a piece deleted and restored
 * leaves every student's grades exactly as they were, in every view and grading style (read through calc.js, as the
 * golden grades are); and 30 days after a delete the piece is gone for good. Signed in, what is sent and Undo's marks
 * are pinned in tests/pin.test.js and tests/pin-gradebook-writes.test.js; the screens in e2e/recently-deleted.spec.js.
 */
import './setup.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, canonical, differences, loadDemoClass, recordClass } from './helpers/golden-grades.js';

const DAY = 24 * 60 * 60 * 1000;
let wasDemo;
let cid;

beforeAll(() => {
  wasDemo = window.isDemoMode;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  cid = loadDemoClass();
});

afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
  clearProfCache();
});

/* The pieces that hold the most marks, of each way of scoring, so a delete moves grades. */
function busiest() {
  const count = {};
  Object.values(getScores(cid)).forEach(list =>
    list.forEach(e => (count[e.assessmentId] = (count[e.assessmentId] || 0) + 1)),
  );
  const seen = {};
  return getAssessments(cid)
    .slice()
    .sort((a, b) => (count[b.id] || 0) - (count[a.id] || 0))
    .filter(a => count[a.id] && !seen[a.scoreMode || 'proficiency'] && (seen[a.scoreMode || 'proficiency'] = true))
    .map(a => a.id);
}

describe('Recently Deleted in Demo Mode', () => {
  it('every student’s grades are the same after a delete and a restore as before it', () => {
    const pieces = busiest();
    expect(pieces.length).toBeGreaterThan(1);
    const before = canonical(recordClass(cid).record, '');
    pieces.forEach(aid => expect(RecentlyDeleted.remove(cid, aid)).toBe(true));
    // Deleted, the grades move: the check below is not passing on a delete that did nothing.
    expect(differences(before, canonical(recordClass(cid).record, '')).length).toBeGreaterThan(0);
    expect(getAssessments(cid).some(a => pieces.includes(a.id))).toBe(false);
    pieces.forEach(aid => RecentlyDeleted.restore(cid, aid));
    expect(differences(before, canonical(recordClass(cid).record, ''))).toEqual([]);
  });

  it('lists a deleted piece with 30 days left, and after 30 days it is gone for good', async () => {
    const [aid] = busiest();
    const title = getAssessments(cid).find(a => a.id === aid).title;
    RecentlyDeleted.remove(cid, aid);
    const { rows } = await RecentlyDeleted.list(cid);
    expect(rows.map(r => [r.id, r.title, RecentlyDeleted.daysLeft(r.goneAfter)])).toEqual([
      [aid, title, '30 days left'],
    ]);
    vi.setSystemTime(new Date(Date.parse(FROZEN_AT) + 30 * DAY));
    expect((await RecentlyDeleted.list(cid)).rows).toEqual([]);
    expect(await RecentlyDeleted.restore(cid, aid)).toEqual({ restored: false, gone: true });
    expect(getAssessments(cid).some(a => a.id === aid)).toBe(false);
  });
});
