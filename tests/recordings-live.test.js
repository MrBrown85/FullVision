/**
 * The live halves of the recordings seam (audio submissions, slice A9): s/rec-data-live.ts (RecDataLive, the
 * with a stand-in edge function and database.
 *
 * - Every route RecDataLive asks is in the student page's allow-list (CLASS_ROUTES in s/app.ts) and served by the
 *   edge function (RECORDING_ROUTES).
 * - A part: started with its base type (no codec), uploaded to the link with that type, finished; a refusal
 *   rejects with the server's code.
 * - The server's answers become RecData's shapes; the teacher's list becomes RecordingData's.
 */
import { appSource } from './helpers/app-source.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { runInThisContext } from 'vm';
import { RECORDING_ROUTES } from '../supabase/functions/student-submit/recording-routes.ts';

const load = file => runInThisContext(appSource(file), { filename: file });
load('shared/recording-model.ts');
load('s/rec-data-live.ts');

const PART = {
  id: 'p1',
  name: null,
  by: 'e1',
  speakers: ['e1'],
  ms: 60000,
  keep: [[0, 60000]],
  peaks: [1],
  mime: 'audio/webm',
  at: 'x',
  state: 'ready',
  bytes: 9,
};

let asked;
let answers;
let puts;
beforeEach(() => {
  asked = [];
  puts = [];
  answers = {};
  window.StudentPage = { askClass: async (route, body) => (asked.push([route, body]), answers[route] || { ok: true }) };
  window.XMLHttpRequest = class {
    constructor() {
      this.upload = {};
      this.headers = {};
    }
    open(method, url) {
      this.method = method;
      this.url = url;
    }
    setRequestHeader(k, v) {
      this.headers[k] = v;
    }
    send(body) {
      puts.push([this.method, this.url, this.headers['Content-Type'], body]);
      this.status = 200;
      this.upload.onprogress && this.upload.onprogress({ lengthComputable: true, loaded: 1, total: 1 });
      setTimeout(() => this.onload(), 0);
    }
  };
});

describe('RecDataLive', () => {
  it('asks only routes the page allows and the edge function serves', async () => {
    const app = appSource('s/app.ts');
    expect(app).toMatch(/const CLASS_ROUTES = Object\.assign\(\{\}, window\.RecDataLive\?\.ROUTES, \{/);
    expect(Object.keys(window.RecDataLive.ROUTES).length).toBe(13); // rec-part-split (2026120203) made it 13
    const src = appSource('s/rec-data-live.ts');
    const routes = [...new Set([...src.matchAll(/ask(?:<[^(]*>)?\s*\('(rec[\w-]*)'/g)].map(m => m[1]))].sort();
    expect(routes.length).toBe(13);
    for (const r of routes) {
      expect(Object.hasOwn(RECORDING_ROUTES, r), r).toBe(true);
      expect(window.RecDataLive.ROUTES[r], r).toBe(1);
    }
  });

  it('a part: its base type, the upload, the finish; with progress', async () => {
    answers['rec-part-start'] = { ok: true, part_id: 'p1', upload_url: 'https://up.example/1', part: PART };
    answers['rec-part-finish'] = { ok: true, part: PART };
    const blob = new Blob(['x']);
    const seen = [];
    const part = await window.RecDataLive.addPart(
      'a1',
      { blob, mime: 'audio/webm;codecs=opus', ms: 59999.6, peaks: [101, -1, 50.4], name: 'Intro' },
      f => seen.push(f),
    );
    expect(asked[0][0]).toBe('rec-part-start');
    expect(asked[0][1]).toMatchObject({
      assessment_id: 'a1',
      mime: 'audio/webm',
      ms: 60000,
      peaks: [100, 0, 50],
      bytes: 1,
      name: 'Intro',
    });
    expect(puts).toEqual([['PUT', 'https://up.example/1', 'audio/webm', blob]]);
    expect(asked[1]).toEqual(['rec-part-finish', { part_id: 'p1' }]);
    expect(part).toMatchObject({ id: 'p1', name: '', state: 'ready', keep: [[0, 60000]] });
    expect(seen).toEqual([1]);
  });

  it('types: aliases map, others are refused before the server', async () => {
    const t = window.RecDataLive._baseType;
    expect([t('audio/m4a'), t('video/webm'), t('audio/mp3'), t('audio/x-wav'), t('audio/midi')]).toEqual([
      'audio/x-m4a',
      'audio/webm',
      'audio/mpeg',
      'audio/x-wav',
      '',
    ]);
    await expect(
      window.RecDataLive.addPart('a1', { blob: new Blob(['x']), mime: 'audio/midi', ms: 1 }),
    ).rejects.toThrow('not_audio');
    expect(asked).toEqual([]);
  });

  it("a refusal rejects with the server's code", async () => {
    answers['rec-send'] = { ok: false, error: 'already_sent' };
    await expect(window.RecDataLive.send('a1')).rejects.toThrow('already_sent');
  });

  it("load: the server's answer as a Recording", async () => {
    answers.rec = {
      ok: true,
      assessment_id: 'a1',
      me: 'e1',
      parts: [PART],
      members: [{ id: 'e1', name: 'Cece', initials: 'CT' }],
      status: 'sent',
      sent_at: 't',
      sent_by: 'e1',
      can_unsend: true,
      link: null,
      transcript: { by: 'students', lang: 'en', lines: [] },
      target_ms: 300000,
      target_per: 'each',
      settings: { open: true, late_now: true },
    };
    const r = await window.RecDataLive.load('a1');
    expect(r).toMatchObject({
      assessmentId: 'a1',
      status: 'sent',
      canUnsend: true,
      targetMs: 300000,
      targetPer: 'each',
      window: 'late',
    });
    expect(r.members).toEqual([{ id: 'e1', name: 'Cece', initials: 'CT' }]);
  });

  it('send passes the transcript without its by, then loads', async () => {
    answers.rec = { ok: true, assessment_id: 'a1', parts: [], members: [], status: 'sent', settings: {} };
    await window.RecDataLive.send('a1', {
      transcript: { by: 'students', lang: 'en', lines: [{ at: 0, part: 'p1', text: 'Hi' }] },
    });
    expect(asked[0][1].transcript).toEqual({ lang: 'en', lines: [{ at: 0, part: 'p1', text: 'Hi' }] });
    expect(asked[0][1].request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(asked[1][0]).toBe('rec');
  });
});
