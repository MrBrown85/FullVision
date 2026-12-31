// @ts-check
/* TakeSyncDemo: Demo Mode's half of TakeSync (docs/plans/audio-submissions-plan.md, "A take is saved to the server as
   it is recorded"). The "server" is this page's memory: a take's pieces, kept the way the live half's storage and
   database will keep them, under the same limits and refusal codes, so tests/take-contract.test.js holds both to one
   behaviour. Nothing leaves the page and a reload empties it (Demo Mode keeps nothing across a reload).
   `half` is what TakeSync calls: start, links, put, drop, list, read (every call may reject with an Error whose message
   is the code: network, link_expired, piece_too_big, piece_conflict, too_many_pieces, take_gone).
   `sim` is for a spec or a demo walk-through: network(on) makes every call fail as a dead network does; expireLinks()
   ends every link handed out; lostDevice(sync) loses a device's memory and unsent pieces while the server's copy stays;
   secondDevice(student) is another device of the same student with its own empty store; reset() empties the server;
   `server` reads it back (pieces, puts, linkCalls, takes). */
/** A take as the pretend server holds it: its pieces by number, and the device that sent the last one. */
interface DemoTake {
  id: string;
  student: string;
  aid: string;
  mime: string;
  pieces: Record<string, { blob: Blob; ms: number; bytes: number; at: number }>;
  lastDevice?: string;
}

export const TakeSyncDemo = (function () {
  const MAX_PIECE = 262144;
  const MAX_PIECES = 1100;
  const LINK_MS = 900000;
  const ELSEWHERE_MS = 60000;

  const db: {
    takes: Record<string, DemoTake>;
    gone: Record<string, boolean>;
    epoch: number;
    online: boolean;
    puts: { seq: number; keepalive: boolean; takeId: string }[];
    linkCalls: number;
  } = { takes: {}, gone: {}, epoch: 0, online: true, puts: [], linkCalls: 0 };

  function reset() {
    db.takes = {};
    db.gone = {};
    db.epoch = 0;
    db.online = true;
    db.puts = [];
    db.linkCalls = 0;
  }

  function demoDown() {
    if (!db.online) throw new Error('network');
  }

  /**
   * The take of a student for a piece, if any.
   **/
  function demoTakeOf(student: string, aid: string) {
    const id = Object.keys(db.takes).filter(function (k) {
      return db.takes[k].student === student && db.takes[k].aid === aid;
    })[0];
    return id ? db.takes[id] : null;
  }

  /** @param t the unbroken run from piece 0 */
  function demoRun(t: DemoTake) {
    const out = { n: 0, ms: 0 };
    while (t.pieces[out.n]) {
      out.ms += t.pieces[out.n].ms;
      out.n++;
    }
    return out;
  }

  function demoNeed(take: TakeSyncTake) {
    const t = db.takes[take.id];
    if (!t) throw new Error('take_gone');
    return t;
  }

  function checkLink(link: string, take: TakeSyncTake, seq: number) {
    const m = /^demo-link:(.+):(\d+):(\d+):(\d+)$/.exec(String(link));
    const ok = m && m[1] === take.id && Number(m[2]) === seq && Number(m[3]) === db.epoch;
    if (!ok || Date.now() - Number(m && m[4]) > LINK_MS) throw new Error('link_expired');
  }

  const half = {
    start: async function (take: TakeSyncTake) {
      demoDown();
      const old = demoTakeOf(take.student || 'demo', take.aid);
      // A take replaced or deleted never comes back; a carried take never replaces a newer one (as the server).
      if (db.gone[take.id] || (take.carried && old && old.id !== take.id)) throw new Error('take_gone');
      if (old && old.id !== take.id) {
        delete db.takes[old.id];
        db.gone[old.id] = true;
      }
      if (!db.takes[take.id])
        db.takes[take.id] = {
          id: take.id,
          student: take.student || 'demo',
          aid: take.aid,
          mime: take.mime,
          pieces: {},
        };
      return { takeId: take.id };
    },
    links: async function (take: TakeSyncTake, from: number, count: number) {
      demoDown();
      db.linkCalls++;
      const t = demoNeed(take);
      if (from >= MAX_PIECES) throw new Error('too_many_pieces');
      const links: string[] = [];
      for (let i = 0; i < Math.min(count, MAX_PIECES - from); i++)
        links.push('demo-link:' + take.id + ':' + (from + i) + ':' + db.epoch + ':' + Date.now());
      const landed = Object.keys(t.pieces).map(function (s) {
        return { seq: Number(s), bytes: t.pieces[s].bytes };
      });
      return { links: links, landed: landed, expiresAt: new Date(Date.now() + LINK_MS).toISOString() };
    },
    put: async function (
      take: TakeSyncTake,
      seq: number,
      link: string,
      blob: Blob,
      ms: number,
      opts?: { keepalive?: boolean },
    ) {
      demoDown();
      db.puts.push({ seq: seq, keepalive: !!(opts && opts.keepalive), takeId: take.id });
      checkLink(link, take, seq);
      const t = demoNeed(take);
      if (blob.size > MAX_PIECE) throw new Error('piece_too_big');
      if (seq >= MAX_PIECES) throw new Error('too_many_pieces');
      const had = t.pieces[seq];
      if (had) {
        if (had.bytes === blob.size) return;
        throw new Error('piece_conflict');
      }
      t.pieces[seq] = { blob: blob, ms: ms, bytes: blob.size, at: Date.now() };
      t.lastDevice = take.device || '';
    },
    drop: async function (take: TakeSyncTake) {
      demoDown();
      // Only the student's own take, as the server: a drop for another's changes nothing.
      const mine = db.takes[take.id];
      if (!mine || mine.student !== (take.student || 'demo')) return;
      db.gone[take.id] = true;
      delete db.takes[take.id];
    },
    /**
     * elsewhere: the newest piece came from ANOTHER device in the last 60 seconds.
     *
     */
    list: async function (aid: string, student: string, device: string) {
      demoDown();
      const t = demoTakeOf(student || 'demo', aid);
      const r = t && demoRun(t);
      if (!t || !r || !r.n) return null;
      const last = Math.max.apply(
        null,
        Object.keys(t.pieces).map(function (s) {
          return t!.pieces[s].at;
        }),
      );
      return {
        takeId: t.id,
        pieces: r.n,
        ms: r.ms,
        mime: t.mime,
        lastAt: new Date(last).toISOString(),
        elsewhere: Date.now() - last < ELSEWHERE_MS && t.lastDevice !== (device || ''),
      };
    },
    read: async function (aid: string, student: string) {
      demoDown();
      const t = demoTakeOf(student || 'demo', aid);
      const r = t && demoRun(t);
      if (!t || !r || !r.n) return null;
      const pieces: Blob[] = [];
      for (let i = 0; i < r.n; i++) pieces.push(t.pieces[i].blob);
      return { mime: t.mime, ms: r.ms, pieces: pieces };
    },
  };

  const sim = {
    reset: reset,
    network: function (on: boolean) {
      db.online = on;
    },
    expireLinks: function () {
      db.epoch++;
    },
    /** @param sync a TakeSync */
    lostDevice: function (sync: TakeSyncApi) {
      return sync.lose();
    },
    secondDevice: function (student: string) {
      const w = window;
      const other = 'demo-device-' + Math.random().toString(36).slice(2);
      return w.TakeSyncMake({ demo: true, store: w.TakeSyncDevice.memoryStore(), student: student, deviceId: other });
    },
  };

  const server = {
    /**
     * The piece numbers on the server for a student's take of a piece.
     *
     */
    pieces: function (aid: string, student: string) {
      const t = demoTakeOf(student || 'demo', aid);
      return t
        ? Object.keys(t.pieces)
            .map(Number)
            .sort(function (a, b) {
              return a - b;
            })
        : [];
    },
    /**
     * The bytes of one piece.
     *
     */
    blob: function (aid: string, seq: number, student: string) {
      const t = demoTakeOf(student || 'demo', aid);
      return t && t.pieces[seq] ? t.pieces[seq].blob : null;
    },
    /** How many unfinished takes the server holds for a student (all pieces). */
    takes: function (student: string) {
      return Object.keys(db.takes).filter(function (k) {
        return db.takes[k].student === (student || 'demo');
      }).length;
    },
    puts: function () {
      return db.puts.slice();
    },
    linkCalls: function () {
      return db.linkCalls;
    },
  };

  return { half: half, sim: sim, server: server };
})();

window.TakeSyncDemo = TakeSyncDemo; // bridge until the classic files that read it import it
