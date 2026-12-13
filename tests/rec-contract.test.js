/**
 * The seams' contract (tests/helpers/rec-contract.js), run against the Demo halves: every field and refusal code
 * the recording and group screens read, as RecData, RecordingData, TeamData and TeamRequests answer them in Demo
 * Mode. And the seam's own work for a live half (s/rec-shape.js, shared/data-recordings-shape.js): a live answer
 * missing fields still reaches the screens whole, a server's code reaches them by the seam's name with a sentence
 * of its own, a part made on the page ('<id>~2') never reaches the server, and a comment save that fails is held
 * and tried again.
 */
import { appSource } from './helpers/app-source.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { runInThisContext } from 'vm';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { openStudentPage } from './helpers/student-page-context.js';
import {
  checkFeedback,
  checkSettings,
  checkStudentRecording,
  checkStudentRow,
  checkTeacherComments,
  checkTeacherRecording,
  checkTeamAsking,
  checkTeamState,
} from './helpers/rec-contract.js';

// In a block: a module's const can be declared again when a test loads its file a second time.
const load = file => runInThisContext('{' + appSource(file) + '\n}', { filename: file });
load('s/rec-data-files.js');
load('s/rec-data-split.js');
load('s/rec-data.js');
load('s/rec-shape.js');
load('s/rec-words.js');

const R = () => window.RecData;

describe('RecData (student), Demo Mode', () => {
  it('every preset answers load, list and feedback in the seam’s shape', async () => {
    for (const preset of R().presets) {
      const aid = R().demo(preset);
      const rec = await R().load(aid);
      checkStudentRecording(rec);
      // Demo is already in the seam's shape: putting it through the shape changes nothing the screens read.
      expect(RecShape.recording(rec)).toEqual(Object.assign({}, rec, { parts: rec.parts.map(RecShape.part) }));
      const rows = await R().list();
      rows.forEach(checkStudentRow);
      checkFeedback(await R().feedback(aid));
    }
  });
  it('revise carries { sendBy, fix, returnedAt }; closed carries its last day; send clears revise', async () => {
    const rec = await R().load(R().demo('revise'));
    expect(Object.keys(rec.revise)).toEqual(['sendBy', 'fix', 'returnedAt']);
    expect((await R().load(R().demo('closed'))).closesOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const aid = R().demo('revise');
    const sent = await R().send(aid, {});
    expect(sent.revise).toBe(null);
  });
  it('every code the Demo half refuses with is one of the seam’s, with a sentence of its own', async () => {
    const codes = [];
    const catchCode = p =>
      p.then(
        () => codes.push('resolved'),
        e => codes.push(e.message),
      );
    let aid = R().demo('sent');
    await catchCode(R().addPart(aid, { blob: new Blob(['x']), ms: 1 }));
    aid = R().demo('none');
    await catchCode(R().send(aid, {}));
    await catchCode(R().sendLink(aid, 'nope'));
    aid = R().demo('partner');
    await catchCode(R().deletePart(aid, 'dp-2'));
    expect(codes).toEqual(['locked', 'nothing_to_send', 'bad_link', 'not_yours']);
    for (const code of codes) expect(RecShape.REFUSALS).toContain(code);
    // A lost connection says the screen's own "check your connection" sentence; every other code has its own.
    for (const code of RecShape.REFUSALS.filter(c => c !== 'network')) {
      expect([code, RecWords.say({ message: code }, 'FALLBACK')]).not.toEqual([code, 'FALLBACK']);
      expect(RecWords.say({ message: code })).toMatch(/^[A-Z].*[.]$/);
    }
  });
});

describe('RecData (student), a live half through the seam', () => {
  let calls;
  beforeEach(() => {
    calls = [];
    location.hash = '';
    window.RecData.demo; // the module is loaded; leave Demo Mode
  });
  afterEach(() => {
    delete window.RecDataLive;
  });
  /** A page that is not in Demo Mode: a fresh copy of the module, so its Demo switch is off. */
  function liveSeam(liveApi) {
    load('s/rec-data.js');
    window.RecDataLive = liveApi;
    return window.RecData;
  }
  it('fills every field a live answer leaves out, and keeps an uploading part as uploading', async () => {
    const D = liveSeam({
      load: () => ({
        assessmentId: 'a1',
        status: 'draft',
        me: 'e1',
        parts: [
          { id: 'p1', by: 'e1', ms: 1000 },
          { id: 'p2', by: 'e2', ms: 0, state: 'uploading' },
        ],
      }),
      list: () => [
        {
          assessmentId: 'a1',
          settings: {
            takesRecording: true,
            minutes: null,
            per: 'all',
            takesLink: false,
            selfGroups: 'no',
            groupMax: null,
          },
          summary: {},
        },
      ],
    });
    const rec = await D.load('a1');
    checkStudentRecording(rec);
    expect(rec.parts.map(p => p.state)).toEqual(['ready', 'uploading']);
    expect(RecordingModel.ready(rec.parts).map(p => p.id)).toEqual(['p1']);
    expect(RecordingModel.uploading(rec.parts)).toBe(true);
    (await D.list()).forEach(checkStudentRow);
  });
  it('names a server’s refusal by the seam’s code', async () => {
    const pairs = {
      already_sent: 'locked',
      grading_started: 'grading_started',
      work_closed: 'closed',
      no_parts: 'nothing_to_send',
      uploading: 'uploading',
      https_only: 'https_only',
      not_yours: 'not_yours',
      card_expired: 'signed_out',
      something_new: 'network',
    };
    for (const [live, seam] of Object.entries(pairs)) {
      const D = liveSeam({
        send: () => Promise.reject(new Error(live)),
      });
      await expect(D.send('a1', {})).rejects.toThrow(seam);
    }
  });
  it('never sends a part id made on the page (RecordingModel.split’s ~2) to the server', async () => {
    const D = liveSeam({
      updatePart: (...a) => calls.push(['update', ...a]),
      movePart: (...a) => calls.push(['move', ...a]),
      deletePart: (...a) => calls.push(['delete', ...a]),
    });
    await expect(D.updatePart('a1', 'p1~2', { keep: [[0, 1]] })).rejects.toThrow('not_found');
    await expect(D.movePart('a1', 'p1~2', null)).rejects.toThrow('not_found');
    await expect(D.deletePart('a1', 'p1~2')).rejects.toThrow('not_found');
    expect(calls).toEqual([]);
    await D.deletePart('a1', 'p1');
    expect(calls).toEqual([['delete', 'a1', 'p1']]);
  });
});

describe('RecordingData (teacher), Demo Mode', () => {
  let wasDemo;
  beforeAll(() => {
    wasDemo = window.isDemoMode;
    load('shared/seed-data.js');
    load('shared/seed-recordings.js');
  });
  afterAll(() => {
    window.isDemoMode = wasDemo;
    CURRICULUM_INDEX = null;
    localStorage.clear();
    clearProfCache();
  });
  beforeEach(() => {
    window.isDemoMode = () => true;
    Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
    localStorage.clear();
    CURRICULUM_INDEX = newBankIndex(['SCI8']);
    seedIfNeeded();
  });
  it('every seeded recording and its comments, in the seam’s shape', () => {
    const items = JSON.parse(localStorage.getItem('gb-student-recordings-sci8')).items;
    expect(items.length).toBeGreaterThan(1);
    for (const i of items) {
      const rec = RecordingData.of('sci8', i.aid, i.sid);
      checkTeacherRecording(rec);
      expect(RecordingShape.recording(rec)).toMatchObject(rec);
      checkTeacherComments(RecordingData.comments('sci8', i.aid, i.sid));
      checkSettings(RecordingData.settings('sci8', i.aid));
    }
    expect(typeof RecordingData.minutes('sci8', items[0].aid)).toBe('number');
  });
  it('sync and saveSettings do nothing in Demo Mode', async () => {
    window.RecordingDataLive = { refresh: vi.fn(), saveSettings: vi.fn() };
    localStorage.setItem('fv-build-recordings', '1');
    await RecordingData.sync('sci8', { force: true });
    await RecordingData.saveSettings('sci8', 'sci8a5', { takes_link: true });
    expect(window.RecordingDataLive.refresh).not.toHaveBeenCalled();
    expect(window.RecordingDataLive.saveSettings).not.toHaveBeenCalled();
    delete window.RecordingDataLive;
  });
});

describe('RecordingData (teacher), a live half through the seam', () => {
  let wasDemo;
  beforeEach(() => {
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => false;
    localStorage.setItem('fv-build-recordings', '1');
  });
  afterEach(() => {
    window.isDemoMode = wasDemo;
    localStorage.removeItem('fv-build-recordings');
    delete window.RecordingDataLive;
    vi.useRealTimers();
  });
  const raw = {
    assessmentId: 'a1',
    me: 'e1',
    members: [{ id: 'e1', name: 'Priya Kaur', initials: 'PK' }],
    parts: [
      { id: 'p1', by: 'e1', ms: 1000 },
      { id: 'p2', by: 'e1', ms: 500, state: 'uploading' },
    ],
  };
  it('puts what of() answers in the shape, leaving out a part still uploading', () => {
    window.RecordingDataLive = { of: () => raw };
    const rec = RecordingData.of('c1', 'a1', 'e1');
    checkTeacherRecording(rec);
    expect(rec.parts.map(p => p.id)).toEqual(['p1']);
    expect(rec.status).toBe('sent');
  });
  it('sync reads at most every 30 seconds unless forced, and draws again only when something changed', async () => {
    const refresh = vi.fn(() => Promise.resolve({ changed: true }));
    window.RecordingDataLive = { refresh };
    // Set, not spyOn: _invalidateAndRerender is a getter and setter on window (shared/data.js's module bridge), and
    // only the setter reaches the module's own calls and any file that imports it (rules.mjs, TEST_SEAMS).
    const real = _invalidateAndRerender;
    const redraw = vi.fn();
    globalThis._invalidateAndRerender = redraw;
    try {
      await RecordingData.sync('c-sync');
      await RecordingData.sync('c-sync');
      expect(refresh).toHaveBeenCalledTimes(1);
      await RecordingData.sync('c-sync', { force: true });
      expect(refresh).toHaveBeenCalledTimes(2);
      expect(redraw).toHaveBeenCalledTimes(2);
      refresh.mockImplementation(() => Promise.reject(new Error('network')));
      await expect(RecordingData.sync('c-sync', { force: true })).resolves.toBeUndefined();
    } finally {
      globalThis._invalidateAndRerender = real;
    }
  });
  it('sync does nothing with the recordings flag off', async () => {
    localStorage.setItem('fv-build-recordings', '0');
    const refresh = vi.fn();
    window.RecordingDataLive = { refresh };
    await RecordingData.sync('c-off', { force: true });
    expect(refresh).not.toHaveBeenCalled();
  });
  it('a comment save that fails is held, answered by comments(), and tried again until it lands', async () => {
    vi.useFakeTimers();
    let fail = 2;
    const saved = [];
    window.RecordingDataLive = {
      comments: () => [],
      saveComments: (c, a, s, list) =>
        fail-- > 0 ? Promise.reject(new Error('not_found')) : (saved.push(list), Promise.resolve()),
    };
    const list = [{ id: 'k1', at: 1000, crit: null, text: 'Clear opening.' }];
    await RecordingData.saveComments('c1', 'a1', 'e1', list);
    expect(RecordingShape.unsaved('c1', 'a1', 'e1')).toBe(true);
    expect(RecordingData.comments('c1', 'a1', 'e1')).toEqual(list);
    await vi.advanceTimersByTimeAsync(RecordingShape.WAITS[0]);
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(RecordingShape.WAITS[1]);
    expect(saved).toEqual([list]);
    expect(RecordingShape.unsaved('c1', 'a1', 'e1')).toBe(false);
  });
  it('saveSettings goes to the live half, and is refused plainly when there is none', async () => {
    await expect(RecordingData.saveSettings('c1', 'a1', { takes_link: true })).rejects.toThrow('not_ready');
    const saveSettings = vi.fn(() => Promise.resolve());
    window.RecordingDataLive = { saveSettings };
    await RecordingData.saveSettings('c1', 'a1', { takes_link: true });
    expect(saveSettings).toHaveBeenCalledWith('c1', 'a1', { takes_link: true });
  });
});

describe('TeamData and TeamRequests, Demo Mode', () => {
  it('TeamData.get answers every preset in the seam’s shape', async () => {
    for (const preset of ['none', 'started', 'waiting', 'ok', 'refused', 'closed', 'sent']) {
      const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
      ctx.TeamData.demo(preset);
      checkTeamState(await ctx.TeamData.get('demo-fair'));
    }
  });
  it('TeamRequests.asking carries askedAt, and an answer with another askedAt is refused as changed', async () => {
    window.isDemoMode = () => true;
    Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
    localStorage.clear();
    localStorage.setItem('fv-build-workTogether', '1');
    CURRICULUM_INDEX = newBankIndex(['SCI8']);
    seedIfNeeded();
    const pieces = await TeamRequests.asking('sci8');
    expect(pieces.length).toBeGreaterThan(0);
    pieces.forEach(checkTeamAsking);
    const g = pieces[0].groups[0];
    await expect(TeamRequests.answer('sci8', pieces[0].assessmentId, g.id, 'ok', 'then')).rejects.toMatchObject({
      code: 'changed',
    });
    await expect(TeamRequests.answer('sci8', pieces[0].assessmentId, g.id, 'ok', g.askedAt)).resolves.toMatchObject({
      ok: true,
    });
    localStorage.clear();
  });
});
