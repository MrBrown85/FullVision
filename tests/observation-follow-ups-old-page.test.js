/**
 * Observation follow-ups as the old computer app draws them (docs/DECISIONS.md,
 * "Observation follow-ups"): its report and Feedback Pages leave them out,
 * only the files named here have them, and the pieces on screen and the delete
 * question. The data is tests/observation-follow-ups.test.js. This file goes
 * with teacher/.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { readFileSync, readdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/offline-queue.ts')), {
  filename: 'shared/offline-queue.ts',
});

const CID = 'c7000000-0000-4000-8000-000000000001';
const E1 = 'c7000000-0000-4000-8000-000000000011';
const E2 = 'c7000000-0000-4000-8000-000000000012';
const OB = 'c7000000-0000-4000-8000-000000000021';

function seed(field, value) {
  _cache[field][CID] = value;
  localStorage.setItem('gb-' + _DATA_KEYS[field] + '-' + CID, JSON.stringify(value));
}

function students() {
  return [
    { id: E1, firstName: 'Ana', lastName: 'Ames', designations: [], sortName: 'Ames Ana' },
    { id: E2, firstName: 'Ben', lastName: 'Burr', designations: [], sortName: 'Burr Ben' },
  ];
}

function ob(id, extra) {
  return Object.assign(
    {
      id: id,
      text: 'Left the lab early',
      dims: [],
      sentiment: 'concern',
      created: '2026-11-02T18:00:00Z',
      date: '2026-11-02',
    },
    extra || {},
  );
}

function reset() {
  localStorage.clear();
  Object.keys(_cache).forEach(function (field) {
    if (_cache[field] && typeof _cache[field] === 'object' && field !== 'courses' && field !== 'config') {
      _cache[field] = {};
    }
  });
  _idRekeys = {};
}

describe('teacher-only: no report, Comment Bank, export or student page reader sees a follow-up', () => {
  beforeEach(() => {
    reset();
    seed('students', students());
    seed('observations', {
      [E1]: [ob(OB, { sentiment: 'strength', text: 'Helped a classmate' })],
    });
    addObservationFollowUp(CID, OB, 'spoke_with_student', 'FOLLOW-UP WORDS');
  });

  it('in the old computer app, only these files name follow-ups', () => {
    const named = readdirSync(resolve(root, 'teacher'), { recursive: true })
      .map(f => 'teacher/' + f)
      .concat(['shared/obs-card.ts', 'shared/obs-follow-ups.ts'])
      .filter(f => /\.(js|ts)$/.test(f))
      .filter(f =>
        /followUps|follow_ups|follow_up_of|ObsFollowUps|getObservationFollowUps|getOpenConcerns|isOpenConcern/.test(
          readFileSync(resolve(root, f), 'utf-8'),
        ),
      );
    expect(named.sort()).toEqual([
      'shared/obs-card.ts', // the log's strip, only with opts.followUps
      'shared/obs-follow-ups.ts',
      'teacher/assign-comment-popover.ts', // the delete question
      'teacher/page-observations.ts',
      'teacher/student-evidence.ts', // the delete question
    ]);
  });

  it('report blocks, Feedback Pages and the card readers leave them out', () => {
    var st = students()[0];
    expect(ReportBlocks.renderBlockObservations(CID, st)).toContain('Helped a classmate');
    expect(ReportBlocks.renderBlockObservations(CID, st)).not.toContain('FOLLOW-UP WORDS');
    expect(JSON.stringify(ReportFeedback.observations(CID, st, null))).not.toContain('FOLLOW-UP WORDS');
    var ctx = ObsCard.context(CID);
    var card = Object.assign({ studentId: E1 }, getStudentQuickObs(CID, E1)[0]);
    // Every list but the Observations page's log draws the card without them.
    expect(ObsCard.html(card, ctx)).not.toContain('FOLLOW-UP WORDS');
    expect(ObsCard.html(card, ctx, { followUps: true })).toContain('1 follow-up');
  });
});

describe('the pieces on screen', () => {
  beforeEach(() => {
    reset();
    seed('students', students());
    seed('observations', { [E1]: [ob(OB)] });
  });

  it('"2 follow-ups · last Nov 15" names how many and the last date', () => {
    var now = new Date('2026-11-17T12:00:00');
    expect(ObsFollowUps.summaryText([], now)).toBe('');
    expect(ObsFollowUps.summaryText([{ date: '2026-11-15' }], now)).toBe('1 follow-up · last Nov 15');
    expect(ObsFollowUps.summaryText([{ date: '2026-11-03' }, { date: '2026-11-15' }], now)).toBe(
      '2 follow-ups · last Nov 15',
    );
    expect(ObsFollowUps.shortDate({ date: '2025-11-15' }, now)).toBe('Nov 15, 2025');
  });

  it("a card's strip: + Follow Up always; the count, the timeline when open, Resolved on a closed concern", () => {
    var card = Object.assign({ studentId: E1 }, getStudentQuickObs(CID, E1)[0]);
    var html = ObsFollowUps.cardHtml(CID, card);
    expect(html).toContain('+ Follow Up');
    expect(html).not.toContain('obs-fu-toggle');
    addObservationFollowUp(CID, OB, 'called_home', '<b>not bold</b>');
    addObservationFollowUp(CID, OB, 'resolved', '');
    card = Object.assign({ studentId: E1 }, getStudentQuickObs(CID, E1)[0]);
    html = ObsFollowUps.cardHtml(CID, card);
    expect(html).toMatch(/aria-expanded="false"[^>]*>.*2 follow-ups · last/);
    expect(html).toContain('obs-fu-closed');
    expect(html).not.toContain('obs-fu-list');
    ObsFollowUps.reveal(OB);
    html = ObsFollowUps.cardHtml(CID, card);
    expect(html).toContain('obs-fu-list');
    expect(html).toContain('Called Home');
    expect(html).toContain('&lt;b&gt;not bold&lt;/b&gt;');
    expect(html).not.toContain('<b>not bold</b>');
  });

  it("the edit window's panel lists them, or says none yet", () => {
    var card = Object.assign({ studentId: E1 }, getStudentQuickObs(CID, E1)[0]);
    expect(ObsFollowUps.panelHtml(CID, card)).toContain('None yet.');
    addObservationFollowUp(CID, OB, 'spoke_with_student', 'Talked at lunch');
    var html = ObsFollowUps.panelHtml(CID, card);
    expect(html).toContain('Follow-Ups');
    expect(html).toContain('Spoke With Student');
    expect(html).toContain('Talked at lunch');
  });

  it('deleting an observation with follow-ups asks first, saying how many', () => {
    var proceed = vi.fn();
    var asked = vi.fn();
    var original = globalThis.showConfirm;
    globalThis.showConfirm = asked;
    try {
      ObsFollowUps.confirmDelete(CID, OB, proceed);
      expect(proceed).toHaveBeenCalledTimes(1);
      expect(asked).not.toHaveBeenCalled();
      addObservationFollowUp(CID, OB, 'called_home', '');
      addObservationFollowUp(CID, OB, 'resolved', '');
      ObsFollowUps.confirmDelete(CID, OB, proceed);
      expect(asked).toHaveBeenCalledTimes(1);
      expect(asked.mock.calls[0][0]).toBe('Delete this observation and its 2 follow-ups?');
      expect(proceed).toHaveBeenCalledTimes(1);
      asked.mock.calls[0][4]();
      expect(proceed).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.showConfirm = original;
    }
  });

  it('the phone sheet that asks about deleting is given the control that opened it, so Cancel returns focus there', () => {
    var sheet = vi.fn();
    var original = window.MComponents;
    var opener = { focus() {} };
    var focused = document.activeElement;
    document.activeElement = opener;
    window.MComponents = { confirmSheet: sheet };
    try {
      addObservationFollowUp(CID, OB, 'called_home', '');
      ObsFollowUps.confirmDelete(CID, OB, vi.fn());
      expect(sheet).toHaveBeenCalledTimes(1);
      expect(sheet.mock.calls[0][4]).toBe(opener);
    } finally {
      window.MComponents = original;
      document.activeElement = focused;
    }
  });
});
