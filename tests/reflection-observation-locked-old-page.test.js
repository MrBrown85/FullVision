/**
 * In the old computer app, an observation saved from a reflection stays
 * private when it is edited: its edit card shows the context as fixed, with
 * the line "From a reflection. Not used in reports.", and Duplicate Class
 * copies no observations. The data layer's own guard is
 * tests/reflection-observation-locked.test.js. This file goes with teacher/.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { resolve } from 'path';
import { runInThisContext } from 'vm';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

runInThisContext(appSource(resolve(__dirname, '../teacher/page-observations.ts')), {
  filename: 'teacher/page-observations.ts',
});
runInThisContext(appSource(resolve(__dirname, '../teacher/export-all.ts')), {
  filename: 'teacher/export-all.ts',
});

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
  expect(ReportFeedback.observations(CID, ST, null).map(r => r.text)).toEqual(['Led the lab group.']);
}

beforeEach(seed);
afterEach(() => {
  delete COURSES[CID];
  localStorage.clear();
});

describe('the Observations page’s edit card', () => {
  var dom;
  var origDoc;
  beforeEach(() => {
    dom = parseHTML('<!doctype html><html><body></body></html>');
    origDoc = globalThis.document;
    globalThis.document = dom.document;
    vi.useFakeTimers({ toFake: ['setTimeout'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    globalThis.document = origDoc;
  });

  function card() {
    return dom.document.querySelector('.obs-focus-card');
  }
  // The card closes after its fade (a 200 ms timer, moved on here).
  async function closed() {
    await vi.waitFor(() => {
      vi.advanceTimersByTime(250);
      expect(dom.document.querySelector('.obs-focus-backdrop')).toBeNull();
    });
  }
  function click(sel) {
    var el = card().querySelector(sel);
    el.dispatchEvent(new dom.window.Event('click', { bubbles: true }));
  }

  it('shows the context as fixed, with the line, and Save keeps it', async () => {
    expect(PageObservations.openEditor(CID, SID, OB_ID, {})).toBe(true);
    var row = card().querySelector('.obs-focus-row');
    expect(row.textContent).toContain('Context');
    expect(row.textContent).toContain(LINE);
    expect(row.querySelector('[data-action="focusToggleCtxMenu"]')).toBeNull();
    expect(row.querySelector('[data-action="focusPickContext"]')).toBeNull();
    // Change the type and save.
    click('[data-sentiment="strength"]');
    click('[data-action="focusSave"]');
    expect(theOb().sentiment).toBe('strength');
    expectKeptOutOfReports();
    await closed();
  });

  it('another observation still has its context menu', async () => {
    expect(PageObservations.openEditor(CID, SID, 'other', {})).toBe(true);
    var row = card().querySelector('.obs-focus-row');
    expect(row.querySelector('[data-action="focusToggleCtxMenu"]')).not.toBeNull();
    expect(row.textContent).not.toContain(LINE);
    click('[data-action="focusSave"]');
    await closed();
  });
});

describe('paths that copy an observation', () => {
  it('Duplicate Class copies no observations', () => {
    var before = Object.keys(COURSES);
    DashClassManager.duplicateCourse(CID, '');
    var copy = Object.keys(COURSES).find(id => before.indexOf(id) < 0);
    expect(copy).toBeTruthy();
    expect(getAllQuickObs(copy)).toEqual([]);
    delete COURSES[copy];
  });
});
