/**
 * A stand-in for the database and bucket behind the student-submit rec-* routes, for the split contract's live run
 * (tests/rec-split-contract-live.test.js). It answers the statements recording-routes.ts sends the way
 * migrations/2026120102_audio_routes.sql and 2026120203_split_recording_part.sql do, for one piece done by a group of
 * two (`me` and `partner`): a part's rows, its path <class>/<piece>/<student>/<file>, the order, a change to what is kept, Send, delete with
 * the removal queue (a file queued only when no part plays it), rec_links with each part's `file`, and rec_part_split
 * with its rules. The SQL itself is rehearsed on PostgreSQL 17 (migrations/local-test/split_part.py); this keeps the
 * edge function and the live half honest about what they send and read.
 */
import { SQL } from '../../supabase/functions/student-submit/recording-routes.ts';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

export function fakeRecWorld() {
  const COURSE = id(1);
  const PIECE = id(2);
  const me = id(11);
  const partner = id(12);
  let n = 100;
  const parts = [];
  const queue = new Set();
  const objects = new Set();
  const state = { sent: false };

  const json = p => ({
    id: p.id,
    name: p.name,
    by: p.by,
    speakers: [p.by],
    ms: p.ms,
    keep: p.keep,
    peaks: [10, 20],
    mime: 'audio/webm',
    at: p.at,
    state: 'ready',
    bytes: 400,
  });
  const live = () => parts.filter(p => !p.removed).sort((a, b) => a.position - b.position);
  const renumber = () => live().forEach((p, i) => (p.position = i + 1));

  /** A part recorded (by `by`) and its file stored, as on an earlier visit. */
  function stored(by, ms = 60000) {
    const pid = id(++n);
    const path = [COURSE, PIECE, by, pid].join('/');
    objects.add(path);
    parts.push({
      id: pid,
      by,
      name: null,
      ms,
      keep: [[0, ms]],
      at: '2026-11-30T20:00:00Z',
      path,
      file: null,
      req: null,
      position: 1e5,
    });
    renumber();
    return pid;
  }

  function split([, e, pid, at, req]) {
    const p = live().find(x => x.id === pid);
    if (!p) return { ok: false, error: 'not_found' };
    const again = parts.find(x => x.req === req && x.by === e);
    if (again) return { ok: true, replayed: true, part: json(p), second: json(again), order: live().map(x => x.id) };
    if (state.sent) return { ok: false, error: 'already_sent' };
    if (p.by !== e) return { ok: false, error: 'not_yours' };
    const k = p.keep;
    const t = Number(at);
    const first = k.filter(r => r[0] < t).map(r => [r[0], Math.min(r[1], t)]);
    const rest = k.filter(r => r[1] > t).map(r => [Math.max(r[0], t), r[1]]);
    const ms = rs => rs.reduce((s, r) => s + r[1] - r[0], 0);
    if (ms(first) < 1000 || ms(rest) < 1000 || !k.some(r => t >= r[0] && t <= r[1]))
      return { ok: false, error: 'bad_split' };
    const second = { ...p, id: id(++n), name: null, keep: rest, file: p.file || p.id, req, position: p.position + 0.5 };
    p.keep = first;
    parts.push(second);
    renumber();
    return { ok: true, replayed: false, part: json(p), second: json(second), order: live().map(x => x.id) };
  }

  /** rec_part_update: the kept ranges, only by who recorded the part; a whole new list replaces the old. */
  function update([, e, pid, patch]) {
    const p = live().find(x => x.id === pid);
    if (!p) return { ok: false, error: 'not_found' };
    if (state.sent) return { ok: false, error: 'already_sent' };
    const x = JSON.parse(patch);
    if ('keep' in x) {
      if (p.by !== e) return { ok: false, error: 'not_yours' };
      p.keep = x.keep;
    }
    return { ok: true, part: json(p) };
  }

  function remove([, e, pid]) {
    const p = parts.find(x => x.id === pid);
    if (!p || p.removed) return { ok: true, deleted: false };
    if (p.by !== e) return { ok: false, error: 'not_yours' };
    if (state.sent) return { ok: false, error: 'already_sent' };
    parts.splice(parts.indexOf(p), 1);
    // _recording_part_removed: the file goes only when no part plays it any more.
    if (!parts.some(x => x.path === p.path)) queue.add(p.path);
    return { ok: true, deleted: true };
  }

  function move([, , pid, before]) {
    if (state.sent) return { ok: false, error: 'already_sent' };
    const order = live().filter(x => x.id !== pid);
    const at = before ? order.findIndex(x => x.id === before) : order.length;
    order.splice(
      at < 0 ? order.length : at,
      0,
      parts.find(x => x.id === pid),
    );
    order.forEach((x, i) => (x.position = i + 1));
    return { ok: true, order: order.map(x => x.id) };
  }

  const db = {
    call: async (sql, params) => {
      if (sql === SQL.rec)
        return {
          ok: true,
          assessment_id: PIECE,
          me: params[1],
          parts: live().map(json),
          members: [
            { id: me, name: 'Priya Kaur', initials: 'PK' },
            { id: partner, name: 'Jordan Kim', initials: 'JK' },
          ],
          status: state.sent ? 'sent' : 'draft',
          sent_at: null,
          sent_by: null,
          can_unsend: false,
          link: null,
          transcript: null,
          revise: null,
          target_ms: null,
          target_per: 'all',
          settings: { takes_recording: true, takes_link: false, open: true, late_now: false, per: 'all' },
        };
      if (sql === SQL.links)
        return {
          ok: true,
          bucket: 'student-audio',
          parts: live().map(p => ({ id: p.id, path: p.path, mime: 'audio/webm', file: p.file || p.id })),
        };
      if (sql === SQL.split) return split(params);
      if (sql === SQL.update) return update(params);
      if (sql === SQL.remove) return remove(params);
      if (sql === SQL.move) return move(params);
      if (sql === SQL.send) {
        state.sent = true;
        return { ok: true, replayed: false, submission_id: id(90), sent_at: '2026-12-01T05:00:00Z' };
      }
      throw new Error('a statement this stand-in does not answer: ' + sql);
    },
  };

  const store = {
    signUpload: async () => 'https://up.example/1',
    signDownloads: async paths =>
      Object.fromEntries(paths.map(p => [p, 'https://x.supabase.co/storage/v1/object/sign/student-audio/' + p])),
    read: async () => 'missing',
    remove: async ps => ps.forEach(p => objects.delete(p)),
  };

  return {
    db,
    store,
    me,
    partner,
    piece: PIECE,
    stored,
    pathOf: pid => (parts.find(x => x.id === pid) || {}).path,
    kept: path => objects.has(path) && !queue.has(path),
    signed: () => store.signDownloads,
  };
}
