/**
 * The recorder's side of the safety copy (s/rec-safety.js, s/rec-recover.js; docs/plans/audio-submissions-plan.md,
 * "A take is saved to the server as it is recorded"): batching the recorder's pieces to about 10 seconds, the page
 * closing, Keep and the throwing away, which take comes back (device and server), sign-in, sign-out and the 24-hour
 * rule, all against a TakeSync stand-in that records every call. The recorder handing each piece on once it is on the
 * device, and asking for pieces when a device gives none, is shared/audio-rec-session.js with a stand-in
 * MediaRecorder. The whole thing in a browser, through the Demo half: e2e/student-recording-safety.spec.js.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';

const load = file => runInThisContext(appSource(file), { filename: file });
['s/rec-safety.js', 's/rec-recover.js', 'shared/audio-rec-session.js'].forEach(load);

const Safe = () => window.RecSafety;
const Back = () => window.RecRecover;
const blob = (n, size = 10) => new Blob([new Uint8Array(size).fill(n)], { type: 'audio/webm' });
const text = b => b.arrayBuffer().then(a => Array.from(new Uint8Array(a)));

/** A TakeSync that records every call; `rows` are its unsent pieces on the device; `server` what it answers. */
function fakeSync() {
  const calls = [];
  const f = {
    calls,
    rows: [],
    server: null,
    began: 0,
    begin: (aid, o) => (calls.push(['begin', aid, o.mime]), { id: 'take-' + ++f.began, aid, mime: o.mime }),
    push: (t, seq, b, ms) => calls.push(['push', t.id, seq, b, ms]),
    flush: t => (calls.push(['flush', t.id]), Promise.resolve(0)),
    closing: t => calls.push(['closing', t.id]),
    kept: t => calls.push(['kept', t.id, t.aid, t.student]),
    dropped: t => calls.push(['dropped', t.id, t.aid, t.student]),
    as: id => calls.push(['as', id]),
    carry: () => (calls.push(['carry']), Promise.resolve({ queued: 0, wiped: 0 })),
    useDemo: on => calls.push(['useDemo', on]),
    signedOut: () => calls.push(['signedOut']),
    unfinished: () => (f.server instanceof Error ? Promise.reject(f.server) : Promise.resolve(f.server && f.server.u)),
    recover: () => Promise.resolve(f.server && f.server.r),
    device: {
      scan: () => Promise.resolve(f.rows.slice()),
      forgetRow: r => {
        f.rows = f.rows.filter(x => x !== r);
        calls.push(['forget', r.seq]);
        return Promise.resolve();
      },
    },
  };
  return f;
}

let sync;
let flag;
let store;
beforeEach(() => {
  flag = true;
  sync = fakeSync();
  store = {};
  window.TakeSync = sync;
  window.RecStudent = { on: () => flag };
  window.AudioRecorder = { support: () => ({ mime: 'audio/webm' }) };
  window.AudioRecStore = {
    put: (key, n, b, mime, ms) => ((store[key] = { b, mime, ms }), Promise.resolve(true)),
  };
  Object.assign(Safe().who, { student: '', turn: 0, swept: true });
  Safe()
    .open()
    .slice()
    .forEach(l => Safe().cancel(l));
  sync.calls.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  delete window.TakeSync;
});

const pushes = () => sync.calls.filter(c => c[0] === 'push');

describe('recording: pieces to TakeSync in batches of about 10 seconds', () => {
  it('joins three 3-second pieces into one, numbered from 0, with the length of what it holds', async () => {
    const live = {};
    expect(Safe().begin({ aid: 'w' }, live)).toBe('take-1');
    [3000, 6000, 9000, 12000, 15000, 18000].forEach((ms, i) => Safe().piece(live, blob(i), ms));
    const p = pushes();
    expect(p.map(c => [c[2], c[4]])).toEqual([
      [0, 9000],
      [1, 9000],
    ]);
    expect(await text(p[0][3])).toEqual([...Array(10).fill(0), ...Array(10).fill(1), ...Array(10).fill(2)]);
  });

  it('sends early rather than make a piece near 64 KB', () => {
    const live = {};
    Safe().begin({ aid: 'w' }, live);
    Safe().piece(live, blob(1, 40000), 3000);
    Safe().piece(live, blob(2, 40000), 6000);
    expect(pushes().map(c => [c[2], c[3].size, c[4]])).toEqual([[0, 40000, 3000]]);
  });

  it('Stop sends what is left and tries at once; the page hidden sends it with keepalive', () => {
    const live = {};
    Safe().begin({ aid: 'w' }, live);
    Safe().piece(live, blob(1), 3000);
    Safe().hidden();
    expect(sync.calls.slice(-2).map(c => c.slice(0, 3))).toEqual([
      ['push', 'take-1', 0],
      ['closing', 'take-1'],
    ]);
    Safe().piece(live, blob(2), 5000);
    Safe().end(live);
    expect(sync.calls.slice(-2).map(c => c[0])).toEqual(['push', 'flush']);
    expect(pushes()[1][4]).toBe(2000);
    expect(Safe().open()).toEqual([]);
  });

  it('nothing TakeSync does can reach the recorder', () => {
    sync.push = () => {
      throw new Error('boom');
    };
    const live = {};
    Safe().begin({ aid: 'w' }, live);
    expect(() => [3000, 6000, 9000].forEach(ms => Safe().piece(live, blob(1), ms))).not.toThrow();
    expect(() => Safe().end(live)).not.toThrow();
  });

  it('Cancel throws the take away and sends nothing more of it', () => {
    const live = {};
    Safe().begin({ aid: 'w' }, live);
    Safe().cancel(live);
    Safe().piece(live, blob(1), 9000);
    Safe().end(live);
    expect(sync.calls.map(c => c[0])).toEqual(['begin', 'dropped']);
  });

  it('Keep and the throwing away name the take its device key ends with', () => {
    Safe().release('fvrec:stu-1:piece-9:take-7', true);
    Safe().release('fvrec:stu-1:piece-9:take-8', false);
    Safe().release('rec-file:whatever', true);
    expect(sync.calls).toEqual([
      ['kept', 'take-7', 'piece-9', 'stu-1'],
      ['dropped', 'take-8', 'piece-9', 'stu-1'],
    ]);
  });

  it('with the recordings flag off nothing is begun or sent', () => {
    flag = false;
    const live = {};
    expect(Safe().begin({ aid: 'w' }, live)).toBe('');
    Safe().piece(live, blob(1), 9000);
    Safe().end(live);
    Safe().hidden();
    Safe().release('fvrec:stu-1:w:take-1', true);
    expect(sync.calls).toEqual([]);
  });
});

const row = (seq, o = {}) => ({
  student: 'stu-1',
  aid: 'w',
  id: 'take-a',
  seq,
  blob: blob(seq + 10),
  ms: 9000,
  mime: 'audio/webm',
  at: Date.now(),
  ...o,
});
const srv = (n, id = 'take-a', o = {}) => ({
  u: { takeId: id, pieces: n, ms: n * 9000, mime: 'audio/webm', lastAt: '', elsewhere: false, ...o },
  r: { blob: blob(99, n), mime: 'audio/webm', ms: n * 9000 },
});
const S = { page: { student: { id: 'stu-1' } } };

describe('which take comes back', () => {
  it('the server fills what the device lacks: its run, then the device’s unsent pieces after it', async () => {
    sync.rows = [row(2), row(3), row(5)];
    sync.server = srv(2);
    expect(await Back().restore(S, { aid: 'w' })).toBe('fvrec:stu-1:w:take-a');
    const got = store['fvrec:stu-1:w:take-a'];
    expect(got.ms).toBe(4 * 9000);
    expect(got.b.size).toBe(2 + 10 + 10);
  });

  it('the device’s own run wins over another take on the server', async () => {
    sync.rows = [row(0), row(1)];
    sync.server = srv(5, 'take-newer');
    expect(await Back().restore(S, { aid: 'w' })).toBe('fvrec:stu-1:w:take-a');
    expect(store['fvrec:stu-1:w:take-a'].ms).toBe(18000);
  });

  it('a server that fails, says nothing or is slow leaves the device’s run alone', async () => {
    sync.rows = [row(0), row(1), row(3)];
    for (const answer of [new Error('network'), null]) {
      sync.server = answer;
      expect(await Back().restore(S, { aid: 'w' })).toBe('fvrec:stu-1:w:take-a');
      expect(store['fvrec:stu-1:w:take-a'].ms).toBe(18000);
    }
    vi.useFakeTimers();
    sync.unfinished = () => new Promise(() => {});
    const p = Back().restore(S, { aid: 'w' });
    await vi.advanceTimersByTimeAsync(Safe().ASK_MS + 10);
    expect(await p).toBe('fvrec:stu-1:w:take-a');
  });

  it('a take going on another device now is not brought from the server', async () => {
    sync.server = srv(2, 'take-a', { elsewhere: true });
    expect(await Back().restore(S, { aid: 'w' })).toBe('');
  });

  it('the server alone, when the device has nothing; nothing when neither has a run from piece 0', async () => {
    sync.server = srv(3, 'take-s');
    expect(await Back().restore(S, { aid: 'w' })).toBe('fvrec:stu-1:w:take-s');
    sync.server = null;
    sync.rows = [row(1), row(2)];
    expect(await Back().restore(S, { aid: 'w' })).toBe('');
  });

  it('never another student’s or another piece’s pieces', async () => {
    sync.rows = [row(0, { student: 'stu-2' }), row(0, { aid: 'other' })];
    expect(await Back().restore(S, { aid: 'w' })).toBe('');
  });

  it('a piece that landed between the server’s two answers: the server’s run is taken alone', async () => {
    sync.rows = [row(2), row(3)];
    sync.server = srv(2);
    sync.server.r.ms = 27000; // a third piece landed after unfinished() answered
    expect(await Back().restore(S, { aid: 'w' })).toBe('fvrec:stu-1:w:take-a');
    expect(store['fvrec:stu-1:w:take-a'].ms).toBe(27000);
  });
});

describe('sign-in, sign-out and the 24 hours', () => {
  const page = (id, classes = []) => ({ demo: true, page: { student: { id }, classes } });

  it('a sign-in tells TakeSync who it is and carries once; a redraw does nothing', () => {
    Back().seen(page('stu-1'));
    Back().seen(page('stu-1'));
    expect(sync.calls).toEqual([['useDemo', true], ['as', 'stu-1'], ['carry']]);
  });

  it('a class switched to in the same session is the same student: nothing of theirs is wiped', () => {
    Back().seen(page('stu-1'));
    sync.calls.length = 0;
    Back().seen(page('stu-1-hum', [{ enrollmentId: 'stu-1' }, { enrollmentId: 'stu-1-hum' }]));
    expect(sync.calls).toEqual([
      ['useDemo', true],
      ['as', 'stu-1-hum'],
    ]);
  });

  it('a sign-out stops the recording, hands its last pieces over, then stops the sending', async () => {
    Back().seen(page('stu-1'));
    const live = {};
    Safe().begin({ aid: 'w' }, live);
    Safe().piece(live, blob(1), 3000);
    let stopped;
    live.handle = { stop: () => new Promise(r => (stopped = r)) };
    const R = { live };
    sync.calls.length = 0;
    const done = Back().signOut({ rec: R });
    expect(R.live).toBe(null);
    expect(sync.calls).toEqual([]);
    Safe().piece(live, blob(2), 4500); // the recorder's last piece, as it stops
    stopped();
    await done;
    expect(sync.calls.map(c => c[0])).toEqual(['push', 'flush', 'signedOut']);
    expect(pushes()[0][4]).toBe(4500);
  });

  it('a student who signed in while the last one’s sign-out was finishing is not stopped', async () => {
    let stopped;
    const live = { handle: { stop: () => new Promise(r => (stopped = r)) } };
    const done = Back().signOut({ rec: { live } });
    Back().seen(page('stu-2'));
    stopped();
    await done;
    expect(sync.calls.map(c => c[0])).not.toContain('signedOut');
  });

  it('unsent pieces older than 24 hours are wiped, of anyone', async () => {
    sync.rows = [row(0, { at: Date.now() - Safe().DAY_MS - 1000 }), row(1), row(2, { student: 'stu-9', at: 0 })];
    await Back().sweep();
    expect(sync.rows.map(r => r.seq)).toEqual([1]);
  });

  it('the first draw signed in sweeps once', async () => {
    Safe().who.swept = false;
    sync.rows = [row(0, { at: 0 })];
    Back().seen(page('stu-1'));
    Back().seen(page('stu-1'));
    await Promise.resolve();
    await Promise.resolve();
    expect(sync.calls.filter(c => c[0] === 'forget')).toEqual([['forget', 0]]);
  });
});

describe('the recorder hands each piece on once it is on the device', () => {
  let recs;
  beforeEach(() => {
    recs = [];
    if (!document.removeEventListener) document.removeEventListener = () => {};
    window.MediaRecorder = class {
      constructor() {
        this.state = 'inactive';
        recs.push(this);
        this.asked = 0;
      }
      start() {
        this.state = 'recording';
      }
      requestData() {
        this.asked++;
      }
      stop() {
        this.state = 'inactive';
        this.onstop && this.onstop();
      }
    };
  });
  afterEach(() => delete window.MediaRecorder);

  const stream = { getAudioTracks: () => [], getTracks: () => [] };
  const cfg = { bits: 32000, pieceMs: 3000, levelMs: 66, silentMs: 8000, quiet: 0.02, levelOf: () => 0 };

  it('in order, each after its own save', async () => {
    const order = [];
    let slow;
    window.AudioRecStore = {
      put: (key, n) => {
        order.push('put ' + n);
        return n === 0 ? new Promise(r => (slow = () => r(true))) : Promise.resolve(true);
      },
    };
    const s = window.AudioRecSession.create(
      { key: 'k', onPiece: (b, n) => order.push('piece ' + n) },
      'audio/webm',
      cfg,
    );
    const h = s.begin(stream);
    recs[0].ondataavailable({ data: blob(1) });
    recs[0].ondataavailable({ data: blob(2) });
    await Promise.resolve();
    expect(order).toEqual(['put 0']);
    slow();
    const res = await h.stop();
    expect(order).toEqual(['put 0', 'piece 0', 'put 1', 'piece 1']);
    expect(res.blob.size).toBe(20);
  });

  it('a device that gives no piece within two pieces’ time is asked on a timer', async () => {
    vi.useFakeTimers();
    window.AudioRecStore = { put: () => Promise.resolve(true) };
    const s = window.AudioRecSession.create({ key: 'k' }, 'audio/webm', cfg);
    s.begin(stream);
    await vi.advanceTimersByTimeAsync(5900);
    expect(recs[0].asked).toBe(0);
    await vi.advanceTimersByTimeAsync(3200);
    expect(recs[0].asked).toBe(1);
    s.finish(null);
    await vi.advanceTimersByTimeAsync(9000);
    expect(recs[0].asked).toBe(1);
  });

  it('a device that does give pieces is not asked', async () => {
    vi.useFakeTimers();
    window.AudioRecStore = { put: () => Promise.resolve(true) };
    const s = window.AudioRecSession.create({ key: 'k' }, 'audio/webm', cfg);
    s.begin(stream);
    recs[0].ondataavailable({ data: blob(1) });
    await vi.advanceTimersByTimeAsync(20000);
    expect(recs[0].asked).toBe(0);
  });
});
