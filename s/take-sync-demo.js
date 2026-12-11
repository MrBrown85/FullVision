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
export const TakeSyncDemo = (function () {
  var MAX_PIECE = 262144;
  var MAX_PIECES = 1100;
  var LINK_MS = 900000;
  var ELSEWHERE_MS = 60000;

  /** @type {{ takes: Record<string, any>, gone: Record<string, boolean>, epoch: number, online: boolean, puts: any[], linkCalls: number }} */
  var db = { takes: {}, gone: {}, epoch: 0, online: true, puts: [], linkCalls: 0 };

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

  /** The take of a student for a piece, if any. @param {string} student @param {string} aid */
  function demoTakeOf(student, aid) {
    var id = Object.keys(db.takes).filter(function (k) {
      return db.takes[k].student === student && db.takes[k].aid === aid;
    })[0];
    return id ? db.takes[id] : null;
  }

  /** @param {any} t the unbroken run from piece 0 */
  function demoRun(t) {
    var out = { n: 0, ms: 0 };
    while (t.pieces[out.n]) {
      out.ms += t.pieces[out.n].ms;
      out.n++;
    }
    return out;
  }

  /** @param {any} take */
  function demoNeed(take) {
    var t = db.takes[take.id];
    if (!t) throw new Error('take_gone');
    return t;
  }

  /** @param {string} link @param {any} take @param {number} seq */
  function checkLink(link, take, seq) {
    var m = /^demo-link:(.+):(\d+):(\d+):(\d+)$/.exec(String(link));
    var ok = m && m[1] === take.id && Number(m[2]) === seq && Number(m[3]) === db.epoch;
    if (!ok || Date.now() - Number(m && m[4]) > LINK_MS) throw new Error('link_expired');
  }

  var half = {
    /** @param {any} take */
    start: async function (take) {
      demoDown();
      var old = demoTakeOf(take.student || 'demo', take.aid);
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
    /** @param {any} take @param {number} from @param {number} count */
    links: async function (take, from, count) {
      demoDown();
      db.linkCalls++;
      var t = demoNeed(take);
      if (from >= MAX_PIECES) throw new Error('too_many_pieces');
      var links = [];
      for (var i = 0; i < Math.min(count, MAX_PIECES - from); i++)
        links.push('demo-link:' + take.id + ':' + (from + i) + ':' + db.epoch + ':' + Date.now());
      var landed = Object.keys(t.pieces).map(function (s) {
        return { seq: Number(s), bytes: t.pieces[s].bytes };
      });
      return { links: links, landed: landed, expiresAt: new Date(Date.now() + LINK_MS).toISOString() };
    },
    /** @param {any} take @param {number} seq @param {string} link @param {Blob} blob @param {number} ms @param {{ keepalive?: boolean }} [opts] */
    put: async function (take, seq, link, blob, ms, opts) {
      demoDown();
      db.puts.push({ seq: seq, keepalive: !!(opts && opts.keepalive), takeId: take.id });
      checkLink(link, take, seq);
      var t = demoNeed(take);
      if (blob.size > MAX_PIECE) throw new Error('piece_too_big');
      if (seq >= MAX_PIECES) throw new Error('too_many_pieces');
      var had = t.pieces[seq];
      if (had) {
        if (had.bytes === blob.size) return;
        throw new Error('piece_conflict');
      }
      t.pieces[seq] = { blob: blob, ms: ms, bytes: blob.size, at: Date.now() };
      t.lastDevice = take.device || '';
    },
    /** @param {any} take */
    drop: async function (take) {
      demoDown();
      // Only the student's own take, as the server: a drop for another's changes nothing.
      var mine = db.takes[take.id];
      if (!mine || mine.student !== (take.student || 'demo')) return;
      db.gone[take.id] = true;
      delete db.takes[take.id];
    },
    /** elsewhere: the newest piece came from ANOTHER device in the last 60 seconds. @param {string} aid @param {string} student @param {string} [device] */
    list: async function (aid, student, device) {
      demoDown();
      var t = demoTakeOf(student || 'demo', aid);
      var r = t && demoRun(t);
      if (!t || !r || !r.n) return null;
      var last = Math.max.apply(
        null,
        Object.keys(t.pieces).map(function (s) {
          return t.pieces[s].at;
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
    /** @param {string} aid @param {string} student */
    read: async function (aid, student) {
      demoDown();
      var t = demoTakeOf(student || 'demo', aid);
      var r = t && demoRun(t);
      if (!t || !r || !r.n) return null;
      var pieces = [];
      for (var i = 0; i < r.n; i++) pieces.push(t.pieces[i].blob);
      return { mime: t.mime, ms: r.ms, pieces: pieces };
    },
  };

  var sim = {
    reset: reset,
    /** @param {boolean} on */
    network: function (on) {
      db.online = on;
    },
    expireLinks: function () {
      db.epoch++;
    },
    /** @param {any} sync a TakeSync */
    lostDevice: function (sync) {
      return sync.lose();
    },
    /** @param {string} student */
    secondDevice: function (student) {
      var w = /** @type {any} */ (window);
      var other = 'demo-device-' + Math.random().toString(36).slice(2);
      return w.TakeSyncMake({ demo: true, store: w.TakeSyncDevice.memoryStore(), student: student, deviceId: other });
    },
  };

  var server = {
    /** The piece numbers on the server for a student's take of a piece. @param {string} aid @param {string} [student] */
    pieces: function (aid, student) {
      var t = demoTakeOf(student || 'demo', aid);
      return t
        ? Object.keys(t.pieces)
            .map(Number)
            .sort(function (a, b) {
              return a - b;
            })
        : [];
    },
    /** The bytes of one piece. @param {string} aid @param {number} seq @param {string} [student] */
    blob: function (aid, seq, student) {
      var t = demoTakeOf(student || 'demo', aid);
      return t && t.pieces[seq] ? t.pieces[seq].blob : null;
    },
    /** How many unfinished takes the server holds for a student (all pieces). @param {string} [student] */
    takes: function (student) {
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
