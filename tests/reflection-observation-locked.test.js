/**
 * An observation saved from a reflection stays private when it is edited
 * (S10 follow-up to PR 1092, Colin's ruling 110, "Keep private"). Its
 * context, 'reflection', is the mark that keeps the student's words out of
 * every report, so it is kept for good:
 * - the data layer's save (updateQuickOb) refuses to change it, in Demo Mode
 *   and signed in (what goes to update_observation), so no screen can;
 * - a comment editor changes only the text.
 * (The phone's sheet: tests/mobile-observe-reflection.test.js.)
 * Every other path that copies an observation keeps the mark or leaves it
 * out: Download All My Data says so in the Type column; a class backup and restore keeps it
 * (tests/backup-restore.test.js). The app has no way to duplicate one
 * observation or move it to another student.
 * After each edit, both report doors still leave it out.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { AllMyData } from '../shared/all-my-data.ts';

const CID = 'f1111111-1111-4111-8111-1111111111cc';
const SID = 'f3333333-3333-4333-8333-3333333333cc';
const OB_ID = 'f4444444-4444-4444-8444-4444444444cc';
const ST = { id: SID, firstName: 'Cy', lastName: 'Young' };
const WORDS = 'Next time I’ll find all three reasons first.';
const LINE = 'From a reflection. Not used in reports.';

function seed() {
  localStorage.clear();
  localStorage.setItem('gb-demo-mode', '1');
  COURSES[CID] = { id: CID, name: 'English 10', gradingSystem: 'proficiency' };
  _cache.students[CID] = [ST];
  _cache.observations[CID] = {};
  saveQuickObs(CID, {
    [SID]: [
      {
        id: OB_ID,
        text: 'Plan after Letter: “' + WORDS + '”',
        sentiment: 'note',
        context: 'reflection',
        dims: [],
        date: '2026-10-10',
        created: '2026-10-10T18:00:00.000Z',
      },
      {
        id: 'other',
        text: 'Led the lab group.',
        sentiment: 'strength',
        dims: [],
        date: '2026-10-11',
        created: '2026-10-11T18:00:00.000Z',
      },
    ],
  });
}

function theOb() {
  return getQuickObs(CID)[SID].find(o => o.id === OB_ID);
}

// Both doors a report has to an observation still leave it out.
function expectKeptOutOfReports() {
  expect(theOb().context).toBe('reflection');
  expect(ReportBlocks.renderBlockObservations(CID, ST)).not.toContain(WORDS);
  noteChoice();
  expect(readReportFeedback(CID, SID, 1).observations.map(r => r.text)).toEqual(['Led the lab group.']);
}

beforeEach(seed);
afterEach(() => {
  delete COURSES[CID];
  localStorage.clear();
});

describe('the data layer keeps the context', () => {
  it('in Demo Mode, a new context is refused; text, type and tags still change', () => {
    updateQuickOb(CID, SID, OB_ID, { context: 'discussion', sentiment: 'strength', text: 'Plan: ' + WORDS });
    expect(theOb().context).toBe('reflection');
    expect(theOb().sentiment).toBe('strength');
    expect(theOb().text).toBe('Plan: ' + WORDS);
    expectKeptOutOfReports();
    updateQuickOb(CID, SID, OB_ID, { context: null });
    expectKeptOutOfReports();
    updateQuickOb(CID, SID, OB_ID, { context: '' });
    expectKeptOutOfReports();
  });

  it('signed in, update_observation still sends the reflection context', async () => {
    var calls = [];
    var keep = { getSupabase: globalThis.getSupabase, use: _useSupabase, onLine: navigator.onLine };
    navigator.onLine = true; // the outbox sends only online
    localStorage.removeItem('gb-demo-mode');
    _useSupabase = true;
    _teacherId = 'teacher-uuid';
    globalThis.getSupabase = () => ({
      rpc(name, payload) {
        calls.push({ name, payload });
        return Promise.resolve({ data: null, error: null });
      },
    });
    try {
      updateQuickOb(CID, SID, OB_ID, { context: 'independent', sentiment: 'growth' });
      await vi.waitFor(() => expect(calls.map(c => c.name)).toContain('update_observation'));
    } finally {
      globalThis.getSupabase = keep.getSupabase;
      _useSupabase = keep.use;
      navigator.onLine = keep.onLine;
    }
    var call = calls.find(c => c.name === 'update_observation');
    expect(call).toBeTruthy();
    expect(call.payload.p_patch.context_type).toBe('reflection');
    expect(call.payload.p_patch.sentiment).toBe('growth');
    expectKeptOutOfReports();
  });

  it('any other observation still takes a new context', () => {
    updateQuickOb(CID, SID, 'other', { context: 'discussion' });
    expect(getQuickObs(CID)[SID].find(o => o.id === 'other').context).toBe('discussion');
  });

  it('the grader’s comment editor (text only) keeps it', () => {
    updateQuickOb(CID, SID, OB_ID, { text: 'Edited: ' + WORDS });
    expectKeptOutOfReports();
  });
});

describe('paths that copy an observation', () => {
  it('Download All My Data keeps the mark in the Type column', () => {
    var sheets = AllMyData.rows({ cids: [CID], teacher: 'T', date: '2026-11-11' });
    var obs = sheets.find(s => s.name === 'Observations').rows;
    var mine = obs.find(r => String(r[6]).indexOf(WORDS) >= 0);
    expect(mine[3]).toBe('Note · ' + LINE);
    var other = obs.find(r => r[6] === 'Led the lab group.');
    expect(other[3]).toBe('Strength');
  });
});
