/**
 * A stand-in for the database and Storage behind the rec-take-* routes, answering as
 * migrations/2026120108_recording_takes.sql's student_submit.rec_take_* functions do (migrations/local-test/takes.py
 * proves the SQL itself), and as the bucket student-takes does: a piece lands once, up to 256 KB, never overwritten,
 * through an upload link that dies when the test says. It is the server of the live TakeSync contract run
 * (tests/take-contract-live.test.js): the real handler (supabase/functions/student-submit/handler.ts, take-routes.ts)
 * sits between the live half and it.
 *
 * fakeTakeWorld() gives { db, store, fetch, server, sim, ids }:
 *   db.call(sql, params)   the five statements (and the removal worker's two, answered empty)
 *   store                  signUpload / signDownloads / read / remove, as storage-rest.ts's Store
 *   fetch(url, init)       Storage's side of an upload link (PUT) and a download link (GET)
 *   server                 what the contract reads back: pieces, blob, takes, puts, linkCalls
 *   sim                    network(on), expireLinks()
 *   ids                    uuid(name): the same UUID for a name every time (a piece's or a student's)
 */
import { SQL } from '../../supabase/functions/student-submit/take-routes.ts';
import { SQL as SEND_SQL } from '../../supabase/functions/student-submit/send-routes.ts';

const MAX_PIECE = 262144;
const LINK_LIFE_MS = 2 * 60 * 60 * 1000;
const iso = ms => new Date(ms).toISOString();

export function fakeTakeWorld() {
  const names = new Map();
  const uuid = name => {
    if (!names.has(name)) {
      const n = String(names.size + 1).padStart(12, '0');
      names.set(name, '00000000-0000-4000-8000-' + n);
    }
    return names.get(name);
  };
  const course = uuid('course');
  const w = { takes: new Map(), objects: new Map(), online: true, epoch: 0, puts: [], linkCalls: 0 };
  const prefix = t => [course, t.aid, t.enrollment, t.id].join('/') + '/';

  function landed(t) {
    const out = [];
    for (const [path, o] of w.objects) {
      if (!path.startsWith(prefix(t))) continue;
      const seq = path.slice(prefix(t).length);
      if (/^(0|[1-9][0-9]{0,3})$/.test(seq) && Number(seq) < 1100)
        out.push({ seq: Number(seq), bytes: o.bytes, at: o.at });
    }
    return out.sort((a, b) => a.seq - b.seq);
  }
  function takeJson(t, device) {
    const l = landed(t);
    let run = 0;
    while (l[run] && l[run].seq === run) run++;
    let ms = 0;
    for (let i = 0; i < run; i++) ms += t.pieceMs[i] > 0 ? t.pieceMs[i] : 10000;
    const last = l.length ? Math.max(...l.map(x => x.at)) : null;
    return {
      take_id: t.id,
      assessment_id: t.aid,
      mime: t.mime,
      started_at: iso(t.startedAt),
      last_at: last === null ? null : iso(last),
      pieces: run,
      landed: l.length,
      bytes: l.reduce((n, x) => n + x.bytes, 0),
      ms,
      elsewhere: last !== null && last > Date.now() - 60000 && t.device !== device,
    };
  }
  const mine = (id, e) => {
    const t = w.takes.get(id);
    return t && t.enrollment === e ? t : null;
  };
  // A take replaced or dropped: its pieces are queued for deletion, and while they are its id is gone.
  const pending = new Set();
  const drop = t => {
    pending.add(t.id);
    w.takes.delete(t.id);
    for (const p of [...w.objects.keys()]) if (p.startsWith(prefix(t))) w.objects.delete(p);
  };

  function start([, e, a, mime, id, replace, device]) {
    if (pending.has(id)) return { ok: false, error: 'gone' };
    const had = w.takes.get(id);
    if (had) {
      if (had.enrollment !== e || had.aid !== a || had.mime !== mime) return { ok: false, error: 'not_found' };
      return { ok: true, replayed: true, take: takeJson(had, device) };
    }
    const old = [...w.takes.values()].find(t => t.aid === a && t.enrollment === e);
    if (old) {
      const l = landed(old);
      const lastAt = Math.max(old.startedAt, ...l.map(x => x.at));
      if (old.device !== device && lastAt > Date.now() - 60000) return { ok: false, error: 'elsewhere' };
      if (replace !== old.id)
        return { ok: false, error: 'take_exists', take_id: old.id, started_at: iso(old.startedAt) };
      drop(old);
    }
    const t = {
      id,
      aid: a,
      enrollment: e,
      mime,
      device,
      startedAt: Date.now(),
      pieceMs: [],
      linksTo: 0,
    };
    w.takes.set(id, t);
    return { ok: true, replayed: false, take: takeJson(t, device) };
  }

  function links([, e, id, from, count, ms, device]) {
    const t = mine(id, e);
    if (!t) return { ok: false, error: 'gone' };
    const n = Number(count);
    const f = Number(from);
    if (n > 0) w.linkCalls++;
    for (const [seq, len] of ms ? JSON.parse(ms) : []) t.pieceMs[seq] = len;
    const paths = [];
    for (let seq = f; n > 0 && seq < Math.min(f + n, 1100); seq++) paths.push({ seq, path: prefix(t) + seq });
    t.linksTo = Math.max(t.linksTo, f + n);
    t.device = device;
    const hi = f + Math.max(n, 1);
    return {
      ok: true,
      bucket: 'student-takes',
      take: takeJson(t, device),
      paths,
      landed: landed(t)
        .filter(x => x.seq >= f && x.seq < hi)
        .map(x => [x.seq, x.bytes]),
    };
  }

  function read([, e, id, from, device]) {
    const t = mine(id, e);
    if (!t) return { ok: false, error: 'gone' };
    const l = landed(t).filter(x => x.seq >= Number(from));
    return {
      ok: true,
      bucket: 'student-takes',
      take: takeJson(t, device),
      pieces: l.slice(0, 200).map(x => ({ seq: x.seq, bytes: x.bytes, path: prefix(t) + x.seq })),
      more: l.length > 200,
    };
  }

  const db = {
    call: async (sql, params) => {
      if (sql === SEND_SQL.removalBatch) return { ok: true, items: [], left: 0 };
      if (sql === SQL.start) return start(params);
      if (sql === SQL.links) return links(params);
      if (sql === SQL.read) return read(params);
      if (sql === SQL.list) {
        const [, e, a, device] = params;
        const takes = [...w.takes.values()].filter(t => t.enrollment === e && (a === null || t.aid === a));
        return { ok: true, takes: takes.map(t => takeJson(t, device)) };
      }
      if (sql === SQL.drop) {
        const t = mine(params[2], params[1]);
        if (t) drop(t);
        return { ok: true, dropped: !!t };
      }
      throw new Error('a statement this stand-in does not answer: ' + sql);
    },
  };

  const store = {
    signUpload: async path => `https://store.test/up/${path}?e=${w.epoch}&at=${Date.now()}`,
    signDownloads: async paths => Object.fromEntries(paths.map(p => [p, `https://store.test/dl/${p}`])),
    read: async () => 'missing',
    remove: async () => {},
  };

  async function fetchFake(url, init = {}) {
    if (!w.online) throw new TypeError('Failed to fetch');
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname.replace(/^\/(up|dl)\//, ''));
    if (u.pathname.startsWith('/dl/')) {
      const o = w.objects.get(path);
      return o ? new Response(o.blob, { status: 200 }) : new Response('{"statusCode":"404"}', { status: 400 });
    }
    w.puts.push({ seq: Number(path.split('/').pop()), keepalive: !!init.keepalive });
    if (Number(u.searchParams.get('e')) !== w.epoch || Date.now() - Number(u.searchParams.get('at')) > LINK_LIFE_MS)
      return new Response('{"statusCode":"400","error":"InvalidJWT","message":"jwt expired"}', { status: 400 });
    if (init.body.size > MAX_PIECE)
      return new Response('{"statusCode":"413","error":"Payload too large"}', { status: 413 });
    if (w.objects.has(path)) return new Response('{"statusCode":"409","error":"Duplicate"}', { status: 409 });
    w.objects.set(path, { blob: init.body, bytes: init.body.size, at: Date.now() });
    return new Response('{"Key":"x"}', { status: 200 });
  }

  const takeFor = (aid, student) =>
    [...w.takes.values()].find(t => t.aid === uuid(aid) && t.enrollment === uuid(student)) || null;
  const server = {
    pieces: (aid, student) => {
      const t = takeFor(aid, student);
      return t ? landed(t).map(x => x.seq) : [];
    },
    blob: (aid, seq, student) => {
      const t = takeFor(aid, student);
      const o = t && w.objects.get(prefix(t) + seq);
      return o ? o.blob : null;
    },
    takes: student => [...w.takes.values()].filter(t => t.enrollment === uuid(student)).length,
    puts: () => w.puts.map(p => ({ seq: p.seq, keepalive: p.keepalive })),
    linkCalls: () => w.linkCalls,
  };
  const sim = {
    network: on => (w.online = on),
    expireLinks: () => w.epoch++,
    online: () => w.online,
  };
  return {
    db,
    store,
    fetch: fetchFake,
    server,
    sim,
    ids: { uuid, name: id => [...names].find(([, v]) => v === id)?.[0] },
  };
}
