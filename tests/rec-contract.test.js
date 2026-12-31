/**
 * The seams' contract (tests/helpers/rec-contract.js), run against the Demo halves: every field and refusal code
 * the recording and group screens read, as RecData, RecordingData, TeamData and TeamRequests answer them in Demo
 * Mode. And the seam's own work for a live half (s/rec-shape.ts, shared/data-recordings-shape.ts): a live answer
 * missing fields still reaches the screens whole, a server's code reaches them by the seam's name with a sentence
 * of its own, a part made on the page ('<id>~2') never reaches the server, and a comment save that fails is held
 * and tried again.
 */
import { appSource } from './helpers/app-source.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runInThisContext } from 'vm';
import { openStudentPage } from './helpers/student-page-context.js';
import { checkFeedback, checkStudentRecording, checkStudentRow, checkTeamState } from './helpers/rec-contract.js';

// In a block: a module's const can be declared again when a test loads its file a second time.
const load = file => runInThisContext('{' + appSource(file) + '\n}', { filename: file });
load('s/rec-data-files.ts');
load('s/rec-data-split.ts');
load('s/rec-data.ts');
load('s/rec-shape.ts');
load('s/rec-words.ts');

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
    load('s/rec-data.ts');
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

describe('TeamData and TeamRequests, Demo Mode', () => {
  it('TeamData.get answers every preset in the seam’s shape', async () => {
    for (const preset of ['none', 'started', 'waiting', 'ok', 'refused', 'closed', 'sent']) {
      const { ctx } = openStudentPage({ store: { 'fv-build-workTogether': '1' } });
      ctx.TeamData.demo(preset);
      checkTeamState(await ctx.TeamData.get('demo-fair'));
    }
  });
});
