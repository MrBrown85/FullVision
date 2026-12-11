/**
 * The seams' contract (tests/helpers/rec-contract.js) run against the live halves, end to end without a database:
 * the student page's RecData (s/rec-data.js, s/rec-shape.js) over s/rec-data-live.js, asking the real student-submit
 * handler (supabase/functions/student-submit/handler.ts, recording-routes.ts, rec-shape.ts) whose database answers
 * as migrations/2026120102_audio_routes.sql does; and the teacher's RecordingData (shared/data-recordings.js,
 * shared/data-recordings-shape.js) over shared/data-recordings-live.js, with list_course_recordings answered as
 * migrations/2026120104_audio_teacher.sql does. Every field and refusal code the screens read comes back in the
 * seam's shape; the audit's Dec 1 findings are each held here (newest version, link-only work, members named,
 * minutes once and not for returned work, a wordless comment left out, revise and closesOn, part files as object
 * URLs, refusals by the seam's names).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { runInThisContext } from 'vm';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { SQL } from '../supabase/functions/student-submit/recording-routes.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import {
  checkFeedback,
  checkStudentRecording,
  checkStudentRow,
  checkTeacherComments,
  checkTeacherRecording,
} from './helpers/rec-contract.js';

const load = file => runInThisContext(appSource(file), { filename: file });
// The player's file registry (AudioPlayer.remember / AudioOutput.blobOf), so the fallback for a device that cannot
// play Opus can decode what the live halves hand over.
['shared/audio-timeline.js', 'shared/audio-output.js', 'shared/audio-player.js'].forEach(load);
const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const PIECE = id(1);
const ME = id(11);
const PARTNER = id(12);
const P1 = id(21);
const P2 = id(22);
const P3 = id(23);
const CRIT = id(31);
const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const sqlPart = (pid, by, at, state = 'ready') => ({
  id: pid,
  name: null,
  by,
  speakers: [by],
  ms: 60000,
  keep: [[0, 60000]],
  peaks: [10, 50],
  mime: 'audio/webm',
  at,
  state,
  bytes: 500,
});
const SETTINGS = {
  takes_recording: true,
  takes_link: true,
  minutes: 8,
  per: 'all',
  open: true,
  closes_on: null,
  late_now: false,
  self_groups: 'no',
  self_group_max: null,
};

/* The database's answers, as the SQL gives them, per statement; `world` is changed by each test. */
let world;
function dbAnswer(params, sql) {
  if (world.refuse) return { ok: false, error: world.refuse };
  if (sql === SQL.list)
    return {
      ok: true,
      recordings: [
        {
          assessment_id: PIECE,
          settings: world.settings,
          summary: { status: world.status, parts: world.parts.length, ms: 120000, last_at: null, new_from_partner: 1 },
        },
      ],
    };
  if (sql === SQL.rec)
    return {
      ok: true,
      assessment_id: PIECE,
      me: ME,
      parts: world.parts,
      members: [
        { id: ME, name: 'Priya Kaur', initials: 'PK' },
        { id: PARTNER, name: 'Jordan Kim', initials: 'JK' },
      ],
      status: world.status,
      sent_at: world.status === 'draft' ? null : '2026-12-01T05:00:00.000Z',
      sent_by: world.status === 'draft' ? null : ME,
      can_unsend: false,
      link: null,
      transcript: null,
      revise: world.status === 'revise' ? { revise_by: day(3), what_to_fix: 'Say more at the end.' } : null,
      target_ms: 480000,
      target_per: 'all',
      settings: world.settings,
    };
  if (sql === SQL.links)
    return {
      ok: true,
      bucket: 'student-audio',
      parts: world.parts.map(p => ({ id: p.id, path: [id(9), PIECE, p.by, p.id].join('/') })),
    };
  if (sql === SQL.feedback)
    return {
      ok: true,
      returned: true,
      comments: [
        { id: 'c1', at: 5000, crit: CRIT, text: 'Clear opening.', mark: false },
        { id: 'mk-c2', at: 9000, crit: CRIT, text: '', mark: true },
      ],
      criteria: [{ id: CRIT, name: 'Communicating', level: 3, modifier: 0 }],
    };
  if (sql === SQL.send) return { ok: true, replayed: false, submission_id: id(41), sent_at: '2026-12-01T05:00:00Z' };
  throw new Error('a statement this test does not answer: ' + sql);
}

function studentWorld() {
  const store = {
    signUpload: async () => 'https://up.example/1',
    signDownloads: async paths =>
      Object.fromEntries(paths.map(p => [p, 'https://x.supabase.co/storage/v1/object/sign/student-audio/' + p])),
    read: async () => 'missing',
    remove: async () => {},
  };
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    store,
    db: { call: async (sql, params) => dbAnswer(params, sql) },
    log: () => {},
  });
  window.StudentPage = {
    askClass: async (route, body) => {
      const res = await handle(
        new Request(URL_, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://fullvision.ca',
            'cf-connecting-ip': '203.0.113.7',
          },
          body: JSON.stringify(Object.assign({ route, session: PHONE, enrollment_id: ME }, body)),
        }),
      );
      return res.json();
    },
  };
}

describe('RecData over the live half and the real edge function', () => {
  let fetched;
  beforeAll(() => {
    load('s/rec-data-split.js');
    load('s/rec-data.js'); // a fresh copy: not in Demo Mode
    load('s/rec-shape.js');
    load('s/rec-words.js');
    load('s/rec-data-live.js');
  });
  beforeEach(() => {
    location.hash = '';
    fetched = [];
    world = {
      status: 'draft',
      settings: Object.assign({}, SETTINGS),
      parts: [sqlPart(P1, ME, '2026-12-01T01:00:00Z'), sqlPart(P2, PARTNER, '2026-12-01T02:00:00Z')],
    };
    studentWorld();
    vi.stubGlobal('fetch', async url => {
      fetched.push(url);
      return new Response(new Blob(['RIFF'], { type: 'audio/webm' }), { status: 200 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('load, list and feedback come back in the seam’s shape', async () => {
    const rec = await RecData.load(PIECE);
    checkStudentRecording(rec);
    expect(rec.parts.map(p => [p.id, p.state, p.isNew])).toEqual([
      [P1, 'ready', false],
      [P2, 'ready', true],
    ]);
    const rows = await RecData.list();
    rows.forEach(checkStudentRow);
    expect(rows[0].summary.newFromPartner).toBe(1);
    world.status = 'returned';
    checkFeedback(await RecData.feedback(PIECE));
  });

  it('a partner’s part still uploading stays uploading, and Play All leaves it out', async () => {
    world.parts.push(sqlPart(P3, PARTNER, '2026-12-01T03:00:00Z', 'uploading'));
    const rec = await RecData.load(PIECE);
    checkStudentRecording(rec);
    expect(rec.parts[2].state).toBe('uploading');
    expect(RecordingModel.ready(rec.parts).length).toBe(2);
  });

  it('revise: { sendBy, fix, returnedAt }; a closed piece says its last day', async () => {
    world.status = 'revise';
    let rec = await RecData.load(PIECE);
    checkStudentRecording(rec);
    expect(rec.revise).toEqual({ sendBy: day(3), fix: 'Say more at the end.', returnedAt: null });
    world.status = 'draft';
    world.settings = Object.assign({}, SETTINGS, { open: false, closes_on: day(-2) });
    rec = await RecData.load(PIECE);
    checkStudentRecording(rec);
    expect([rec.window, rec.closesOn]).toEqual(['closed', day(-2)]);
  });

  it('urls: each part fetched once through its link and handed over as an object URL', async () => {
    const urls = await RecData.urls(PIECE);
    expect(Object.keys(urls).sort()).toEqual([P1, P2].sort());
    for (const u of Object.values(urls)) {
      expect(u).toMatch(/^blob:/);
      // Registered with the player, so its fallback can read the file without fetching a blob: address.
      expect(AudioOutput.blobOf(u)).toBeInstanceOf(Blob);
    }
    expect(fetched.length).toBe(2);
    expect(fetched.every(u => u.startsWith('https://x.supabase.co/storage/v1/object/sign/student-audio/'))).toBe(true);
    await RecData.urls(PIECE);
    expect(fetched.length).toBe(2);
  });

  it('urls: a link that ran out is asked for again once', async () => {
    world.parts = [sqlPart(id(24), ME, '2026-12-01T01:00:00Z')];
    let first = true;
    vi.stubGlobal('fetch', async url => {
      fetched.push(url);
      if (first) {
        first = false;
        return new Response('expired', { status: 400 });
      }
      return new Response(new Blob(['RIFF'], { type: 'audio/webm' }), { status: 200 });
    });
    const urls = await RecData.urls(PIECE);
    expect(urls[id(24)]).toMatch(/^blob:/);
    expect(fetched.length).toBe(2);
  });

  it('every refusal the routes give reaches the screens by the seam’s name, with a sentence', async () => {
    const pairs = {
      already_sent: 'locked',
      work_closed: 'closed',
      grading_started: 'grading_started',
      uploading: 'uploading',
      no_parts: 'nothing_to_send',
      revision_open: 'revision_open',
      send_off: 'closed',
      card_expired: 'signed_out',
    };
    for (const [live, seam] of Object.entries(pairs)) {
      world.refuse = live;
      const err = await RecData.send(PIECE, {}).then(
        () => null,
        e => e,
      );
      expect([live, err && err.message]).toEqual([live, seam]);
      expect(RecShape.REFUSALS).toContain(seam);
      expect(RecWords.say(err)).toMatch(/^[A-Z].*\.$/);
    }
    world.refuse = null;
    // http:// is refused by the edge function itself.
    const err = await RecData.sendLink(PIECE, 'http://example.org/my-podcast').then(
      () => null,
      e => e,
    );
    expect(err.message).toBe('https_only');
  });
});

describe('RecordingData over the live half', () => {
  const CID = id(100);
  const A = id(101);
  const S1 = id(111);
  const S2 = id(112);
  const S3 = id(113);
  let saved;
  let wasDemo;
  const raw = (sub, enr, version, sentAt, parts, extra = {}) =>
    Object.assign(
      {
        submission_id: sub,
        assessment_id: A,
        enrollment_id: enr,
        sent_by: enr,
        sent_at: sentAt,
        is_late: false,
        ms: 60000,
        version,
        first: null,
        parts,
        transcript: null,
        teacher_transcript: null,
        comments: [],
        comments_rev: 0,
      },
      extra,
    );
  const tPart = (pid, by, peaks = [20, 30]) => ({
    id: pid,
    name: null,
    by,
    speakers: [by],
    ms: 60000,
    keep: [[0, 60000]],
    peaks,
    mime: 'audio/webm',
    at: '2026-12-01T01:00:00Z',
    path: 'c/a/' + by + '/' + pid,
    kept: true,
  });
  beforeAll(() => {
    load('shared/data-recordings-live.js');
  });
  const swapped = {};
  /** A page global swapped for the test, put back after. */
  const swap = (name, v) => {
    if (!(name in swapped)) swapped[name] = globalThis[name];
    globalThis[name] = v;
  };
  beforeEach(async () => {
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => false;
    localStorage.setItem('fv-build-recordings', '1');
    saved = [];
    swap('getStudents', () => [
      { id: S1, firstName: 'Priya', lastName: 'Kaur' },
      { id: S2, firstName: 'Jordan', lastName: 'Kim' },
      { id: S3, firstName: 'Noor', lastName: 'Amin' },
    ]);
    swap('getStudentWorkGroup', (cid, sid) => (sid === S1 || sid === S2 ? { members: [S1, S2] } : null));
    swap('getGradeReturn', (cid, sid) =>
      sid === S3 ? { is_draft: false, returned_at: '2026-12-02T00:00:00Z' } : null,
    );
    swap('_writeRpc', (name, params) => (saved.push([name, params]), Promise.resolve({ data: {} })));
    swap('_newEntryId', () => id(999));
    swap('_callRpcWithAuthGuard', async () => ({
      data: {
        bucket: 'student-audio',
        settings: [],
        recordings: [
          // Priya sent, then sent again after a revision (version 2): the grader opens version 2.
          raw(id(201), S1, 1, '2026-12-01T01:00:00Z', [tPart(P1, S1), tPart(P2, S2)]),
          raw(id(202), S1, 2, '2026-12-01T06:00:00Z', [tPart(P1, S1, [70, 80]), tPart(P3, S1)], {
            first: {
              submission_id: id(201),
              sent_at: '2026-12-01T01:00:00Z',
              parts: [tPart(P1, S1, []), tPart(P2, S2, [])],
            },
          }),
          // Noor's was returned.
          raw(id(203), S3, 1, '2026-12-01T01:00:00Z', [tPart(id(24), S3)]),
        ],
        links: [
          // A link with no recording: Jordan sent only a link on another piece.
          {
            submission_id: id(204),
            assessment_id: id(102),
            enrollment_id: S2,
            sent_by: S2,
            url: 'https://example.org/x',
            at: '2026-12-01T02:00:00Z',
          },
        ],
      },
      error: null,
    }));
    await RecordingData.sync(CID, { force: true });
  });
  afterEach(() => {
    window.isDemoMode = wasDemo;
    localStorage.removeItem('fv-build-recordings');
    for (const k of Object.keys(swapped)) {
      globalThis[k] = swapped[k];
      delete swapped[k];
    }
  });

  it('of: the newest version, in the seam’s shape, its members named from the class', () => {
    const rec = RecordingData.of(CID, A, S1);
    checkTeacherRecording(rec);
    expect([rec.version, rec.submissionId]).toEqual([2, id(202)]);
    expect(rec.members.map(m => [m.name, m.initials])).toEqual([
      ['Priya Kaur', 'PK'],
      ['Jordan Kim', 'JK'],
    ]);
    // A partner opens the group's newest one too.
    expect(RecordingData.of(CID, A, S2).submissionId).toBe(id(202));
    checkTeacherComments(RecordingData.comments(CID, A, S1));
  });

  it('first: an unchanged part takes its bars from now; a part gone from this sending has none', () => {
    const first = RecordingData.of(CID, A, S1).first;
    expect(first.parts.map(p => [p.id, p.peaks])).toEqual([
      [P1, [70, 80]],
      [P2, []],
    ]);
  });

  it('a link-only sending is there, with no parts', () => {
    const rec = RecordingData.of(CID, id(102), S2);
    checkTeacherRecording(rec);
    expect([rec.parts.length, rec.link.url]).toEqual([0, 'https://example.org/x']);
  });

  it('returned work reads returned; minutes count each newest sending once and none returned', () => {
    expect(RecordingData.of(CID, A, S3).status).toBe('returned');
    expect(RecordingData.of(CID, A, S1).status).toBe('sent');
    // Priya's version 2 only: two parts of a minute each.
    expect(RecordingData.minutes(CID, A)).toBe(2);
  });

  it('a comment with no words is left out unless it is a mark, and a criterion that is not a server id', async () => {
    await RecordingData.saveComments(CID, A, S1, [
      { id: 'k1', at: 1000, crit: CRIT, text: '' },
      { id: 'mk-k2', at: 2000, crit: CRIT, text: '' },
      { id: 'k3', at: 3000, crit: 'communicating', text: 'Clear.' },
    ]);
    const [name, params] = saved.find(s => s[0] === 'save_recording_comments');
    expect(name).toBe('save_recording_comments');
    expect(params.p_submission_id).toBe(id(202));
    expect(params.p_comments).toEqual([
      { id: 'mk-k2', at: 2000, crit: CRIT, text: '' },
      { id: 'k3', at: 3000, crit: null, text: 'Clear.' },
    ]);
  });

  it('openPart: the file with its address, registered with the player until release', async () => {
    vi.stubGlobal('getSupabase', () => ({
      storage: {
        from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: 'https://x.supabase.co/sign/a' } }) }),
      },
    }));
    vi.stubGlobal('fetch', async () => new Response(new Blob(['OggS'], { type: 'audio/ogg' }), { status: 200 }));
    const part = RecordingData.of(CID, A, S1).parts[0];
    const opened = await RecordingData.openPart(CID, part);
    expect(opened.url).toMatch(/^blob:/);
    expect(opened.blob).toBeInstanceOf(Blob);
    expect(AudioOutput.blobOf(opened.url)).toBe(opened.blob);
    opened.release();
    expect(AudioOutput.blobOf(opened.url)).toBeFalsy();
    vi.unstubAllGlobals();
  });

  it('settings: the six keys through set_assessment_recording', async () => {
    await RecordingData.saveSettings(CID, A, { takes_recording: true, self_groups: 'ok' });
    expect(saved.find(s => s[0] === 'set_assessment_recording')[1]).toEqual({
      p_assessment_id: A,
      p_patch: { takes_recording: true, self_groups: 'ok' },
      p_idempotency_key: id(999),
    });
  });
});
