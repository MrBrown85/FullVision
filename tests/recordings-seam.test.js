import { beforeEach, describe, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'fs';
import { runInThisContext } from 'vm';

// In a block: a module's const can be declared again when a test loads its file a second time.
const load = file => runInThisContext('{' + appSource(file) + '\n}', { filename: file });
load('s/rec-data-files.ts');
load('s/rec-data-split.ts');
load('s/rec-data.ts');
load('shared/seed-recordings.ts');

describe('RecData in Demo Mode', () => {
  const R = () => window.RecData;
  it('every preset loads with its numbers', async () => {
    const want = {
      none: [0, 0],
      draft: [2, 292000],
      partner: [2, 465000],
      sent: [3, 537000],
      returned: [3, 537000],
      revise: [3, 537000],
      late: [1, 220000],
      closed: [1, 220000],
      group: [11, 1100000],
    };
    for (const [name, [n, ms]] of Object.entries(want)) {
      const aid = R().demo(name);
      const rec = await R().load(aid);
      expect([name, rec.parts.length, window.RecordingModel.total(rec.parts)]).toEqual([name, n, ms]);
      const [row] = await R().list();
      expect(row.settings).toMatchObject({ takesRecording: true, minutes: 8, per: 'all', takesLink: true });
      expect(row.summary.parts).toBe(n);
    }
  });
  it('the partner preset has a part new from the partner; the group has eight and three new', async () => {
    let aid = R().demo('partner');
    expect((await R().list())[0].summary.newFromPartner).toBe(1);
    aid = R().demo('group');
    const rec = await R().load(aid);
    expect(rec.members.length).toBe(8);
    expect(rec.parts.filter(p => p.isNew).length).toBe(3);
    expect(rec.parts.filter(p => p.by === rec.me).length).toBe(2);
  });
  it('returned gives two comments at 2:14 and 5:30, with levels', async () => {
    const aid = R().demo('returned');
    const f = await R().feedback(aid);
    expect(f.comments.map(c => [c.at, c.crit])).toEqual([
      [134000, 'communicating'],
      [330000, 'creative'],
    ]);
    expect(f.criteria.every(c => c.level > 0)).toBe(true);
    expect((await R().feedback(R().demo('sent'))).comments).toEqual([]);
  });
  it('adds, renames, moves, edits and deletes a part, and sends and unsends', async () => {
    const aid = R().demo('none');
    const blob = new Blob(['x'], { type: 'audio/wav' });
    const p = await R().addPart(aid, { blob, mime: 'audio/wav', ms: 4000, peaks: [1, 2], name: 'x'.repeat(40) });
    expect(p.name.length).toBe(30);
    const q = await R().addPart(aid, { blob, mime: 'audio/wav', ms: 1000, peaks: [], name: '' });
    expect((await R().load(aid)).status).toBe('draft');
    await R().movePart(aid, q.id, p.id);
    expect((await R().load(aid)).parts.map(x => x.id)).toEqual([q.id, p.id]);
    await R().updatePart(aid, q.id, { keep: [[0, 500]] });
    expect((await R().urls(aid))[p.id]).toMatch(/^blob:|^\/assets|^nodedata|^blob/);
    await R().deletePart(aid, p.id);
    const sent = await R().send(aid, {});
    expect(sent.status).toBe('sent');
    await expect(R().addPart(aid, { blob, ms: 1 })).rejects.toThrow('locked');
    expect((await R().unsend(aid)).status).toBe('draft');
  });
  it('a partner part is theirs to edit and delete, yours to rename and move', async () => {
    const aid = R().demo('partner');
    await R().updatePart(aid, 'dp-2', { name: 'Theirs' });
    await expect(R().updatePart(aid, 'dp-2', { keep: [[0, 1]] })).rejects.toThrow('not_yours');
    await expect(R().deletePart(aid, 'dp-2')).rejects.toThrow('not_yours');
  });
  it('takes a link and refuses a bad one', async () => {
    const aid = R().demo('none');
    await expect(R().sendLink(aid, 'nope')).rejects.toThrow('bad_link');
    expect((await R().sendLink(aid, 'https://example.org/a')).link.url).toBe('https://example.org/a');
  });
});

describe('RecData outside Demo Mode', () => {
  it('rejects not_ready, then delegates to RecDataLive', async () => {
    const real = window.RecData;
    delete window.RecData;
    load('s/rec-data.ts');
    load('s/rec-shape.ts');
    try {
      await expect(window.RecData.list()).rejects.toThrow('not_ready');
      window.RecDataLive = { list: () => [{ assessmentId: 'x' }] };
      // Through the seam's shape (s/rec-shape.ts): every field the screens read is there.
      const rows = await window.RecData.list();
      expect(rows).toEqual([
        {
          assessmentId: 'x',
          title: '',
          window: 'open',
          settings: {},
          summary: { status: 'none', parts: 0, ms: 0, lastAt: null, newFromPartner: 0 },
        },
      ]);
    } finally {
      delete window.RecDataLive;
      window.RecData = real;
    }
  });
});

describe('RecordingData and the sample recording', () => {
  beforeEach(() => localStorage.clear());
  it('settings read the piece answers', () => {
    globalThis.getAssessmentStudentWork = () => ({
      takes_recording: true,
      recording_minutes: 8,
      recording_minutes_per: 'each',
      takes_link: true,
      self_groups: 'ok',
      self_group_max: 4,
    });
    expect(window.RecordingData.settings('c', 'a')).toEqual({
      takesRecording: true,
      minutes: 8,
      per: 'each',
      takesLink: true,
      selfGroups: 'ok',
      groupMax: 4,
    });
    globalThis.getAssessmentStudentWork = () => ({});
    expect(window.RecordingData.settings('c', 'a')).toEqual({
      takesRecording: false,
      minutes: null,
      per: 'all',
      takesLink: false,
      selfGroups: 'no',
      groupMax: null,
    });
  });
  it('keeps comments and the teacher transcript, and counts minutes to grade', async () => {
    globalThis._isDemoSession = () => true;
    const rec = { status: 'sent', parts: [{ id: 'p', ms: 90000 }], transcript: null };
    window.RecordingData._seed('c', [{ aid: 'a', sid: 's', rec, comments: [], transcript: null }]);
    expect(window.RecordingData.of('c', 'a', 's').status).toBe('sent');
    expect(window.RecordingData.of('c', 'a', 'zz')).toBeNull();
    expect(window.RecordingData.minutes('c', 'a')).toBe(2);
    await window.RecordingData.saveComments('c', 'a', 's', [{ id: '1', at: 5, crit: null, text: 'Hi' }]);
    expect(window.RecordingData.comments('c', 'a', 's')[0].text).toBe('Hi');
    await window.RecordingData.saveTranscript('c', 'a', 's', { lang: 'en', lines: [] });
    expect(window.RecordingData.transcript('c', 'a', 's').by).toBe('teacher');
    const url = await window.RecordingData.openPart('c', { sample: 2 });
    expect(url.url).toBe('/assets/sample-audio/part-2.wav');
  });
});

describe('RecData in Demo Mode: Sent Again and marks', () => {
  it('the revise preset says its last day and what to fix; sending again clears them', async () => {
    const aid = window.RecData.demo('revise');
    const rec = await window.RecData.load(aid);
    expect(rec.status).toBe('revise');
    // The shape the screens read (s/rec-card-view.ts, s/rec-revise-view.ts): rec.revise = { sendBy, fix, returnedAt }.
    expect(rec.revise.sendBy).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(rec.revise.fix.length).toBeGreaterThan(0);
    expect(rec.revise.returnedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const sent = await window.RecData.send(aid);
    expect([sent.status, sent.revise]).toEqual(['sent', null]);
  });
  it('feedback marks a level clicked at a moment (mk-, no words) and no other comment', async () => {
    const aid = window.RecData.demo('revise');
    const f = await window.RecData.feedback(aid);
    expect(f.comments.filter(c => c.mark).map(c => [c.id.slice(0, 3), c.text])).toEqual([['mk-', '']]);
    expect(f.comments.filter(c => !c.mark).every(c => c.text.length > 0)).toBe(true);
  });
});
