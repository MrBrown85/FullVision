// @ts-check
/* TakeSyncQueue: the one queue behind TakeSync (docs/plans/audio-submissions-plan.md, "A take is saved to the server
   as it is recorded"). It holds each take's unsent pieces and sends them, lowest number first, through a "half"
   (the Demo half, s/take-sync-demo.js, or the live half, TakeSyncLive): start, then links (a batch at a time),
   then put (one piece to its one-time link). The retry, backoff, offline waiting and batching live here, not in the
   halves, so both behave the same. Nothing here throws to the recorder: a failed call only waits and tries again.
   What a half refuses with (an Error whose message is the code) is told apart as:
   - piece_too_big, piece_conflict, too_many_pieces: that one piece is given up (listed in status().refused).
   - link_expired: the links are asked for again, once straight away, then with backoff.
   - take_gone: the server no longer has the take (another device began a newer one); this take's pieces are dropped.
   - anything else (network, session_ended, ...): wait (1 s, 2 s, 4 s ... at most 30 s) and try again.
   Every function takes the queue `q` ({ env, states }) and, where it works on one take, its state `st`. */
export const TakeSyncQueue = (function () {
  var BATCH = 60;
  var BACKOFF_MS = 1000;
  var BACKOFF_MAX_MS = 30000;
  /** @type {Record<string, boolean>} */
  var PIECE_CODES = { piece_too_big: true, piece_conflict: true, too_many_pieces: true };

  /** @param {any} e */
  function codeOf(e) {
    return String((e && e.message) || 'network');
  }

  /** @param {any} st */
  function tqStopTimer(st) {
    if (st.timer) clearTimeout(st.timer);
    st.timer = null;
  }

  /** @param {any} q @param {any} st @param {boolean} wipe */
  function tqRemove(q, st, wipe) {
    tqStopTimer(st);
    st.dropping = false;
    if (wipe) tqWipePending(q, st);
    delete q.states[st.take.id];
  }

  /** Forgets every unsent piece of a take, here and on the device. @param {any} q @param {any} st */
  function tqWipePending(q, st) {
    Object.keys(st.pending).forEach(function (s) {
      q.env.device.forget(st.take, Number(s));
    });
    st.pending = {};
  }

  /** @param {any} q @param {any} take */
  function tqAdd(q, take) {
    Object.keys(q.states).forEach(function (id) {
      var o = q.states[id];
      if (o.take.aid === take.aid && o.take.student === take.student) tqRemove(q, o, true);
    });
    return tqState(q, take);
  }

  /** A take's state, held by the queue; no other take is touched. @param {any} q @param {any} take */
  function tqState(q, take) {
    var st = {
      take: take,
      pending: /** @type {Record<number, { blob: Blob, ms: number }>} */ ({}),
      links: {},
      done: {},
      refused: [],
      started: false,
      dropping: false,
    };
    Object.assign(st, { active: false, again: false, running: null, timer: null, failures: 0, expiredOnce: false });
    Object.assign(st, { at: -1, sent: 0 });
    q.states[take.id] = st;
    return st;
  }

  /** @param {any} st */
  function tqLowest(st) {
    var seqs = Object.keys(st.pending).map(Number);
    return seqs.length ? Math.min.apply(null, seqs) : -1;
  }

  /** A piece is on the server: forget it here and on the device. @param {any} q @param {any} st @param {number} seq */
  function tqLanded(q, st, seq) {
    var p = st.pending[seq];
    if (!p) return;
    delete st.pending[seq];
    st.done[seq] = p.blob.size;
    st.sent++;
    q.env.device.forget(st.take, seq);
  }

  /** @param {any} q @param {any} st @param {number} seq @param {string} code */
  function tqRefuse(q, st, seq, code) {
    st.refused.push({ seq: seq, code: code });
    delete st.pending[seq];
    q.env.device.forget(st.take, seq);
  }

  /** @param {any} q @param {any} st */
  function tqBackoff(q, st) {
    st.failures++;
    tqStopTimer(st);
    st.timer = setTimeout(
      function () {
        st.timer = null;
        tqPump(q, st);
      },
      Math.min(BACKOFF_MAX_MS, BACKOFF_MS * Math.pow(2, st.failures - 1)),
    );
  }

  /** What to do after a half refused a call: true = carry on now, false = stop (a retry is set where it should be). @param {any} q @param {any} st @param {any} e */
  function tqRecover(q, st, e) {
    var code = codeOf(e);
    if (code === 'take_gone') {
      // A carried take that lost to a newer one keeps its unsent pieces on the device (the 24-hour rule wipes them).
      tqRemove(q, st, !st.take.carried);
      return false;
    }
    if (PIECE_CODES[code] && st.at >= 0 && !st.dropping) {
      tqRefuse(q, st, st.at, code);
      return true;
    }
    if (code === 'link_expired') {
      var again = !st.expiredOnce;
      st.expiredOnce = true;
      st.links = {};
      if (again) return true;
    }
    tqBackoff(q, st);
    return false;
  }

  /** Asks for the next batch of links, from `seq`. Returns true when `seq` turned out to be on the server already. @param {any} q @param {any} st @param {any} h @param {number} seq */
  async function tqGetLinks(q, st, h, seq) {
    st.at = seq;
    var r = await h.links(st.take, seq, BATCH);
    (r.links || []).forEach(function (/** @type {string} */ url, /** @type {number} */ i) {
      st.links[seq + i] = url;
    });
    (r.landed || []).forEach(function (/** @type {{ seq: number, bytes: number }} */ l) {
      var p = st.pending[l.seq];
      if (p && p.blob.size === l.bytes) tqLanded(q, st, l.seq);
    });
    if (!st.pending[seq]) return true;
    if (!st.links[seq]) throw new Error('network');
    return false;
  }

  /** One step of the loop; true when it made progress and there may be more. @param {any} q @param {any} st */
  async function tqStep(q, st) {
    var h = q.env.half();
    if (!h) return false;
    if (st.dropping) {
      if (st.started) await h.drop(st.take);
      tqRemove(q, st, true);
      return false;
    }
    if (!st.started) {
      st.at = -1;
      await h.start(st.take);
      st.started = true;
    }
    var seq = tqLowest(st);
    if (seq < 0) return false;
    if (!st.links[seq] && (await tqGetLinks(q, st, h, seq))) return true;
    var p = st.pending[seq];
    st.at = seq;
    await h.put(st.take, seq, st.links[seq], p.blob, p.ms, { keepalive: false });
    st.failures = 0;
    st.expiredOnce = false;
    tqLanded(q, st, seq);
    return true;
  }

  /** @param {any} q @param {any} st */
  async function tqLoop(q, st) {
    st.active = true;
    try {
      for (;;) {
        try {
          while (await tqStep(q, st));
          if (!st.again) break;
          st.again = false;
        } catch (e) {
          if (!tqRecover(q, st, e)) break;
        }
      }
    } finally {
      st.active = false;
    }
  }

  /** @param {any} q @param {any} st @returns {Promise<void>} */
  function tqPump(q, st) {
    if (st.active) {
      st.again = true;
      return st.running;
    }
    st.running = tqLoop(q, st);
    return st.running;
  }

  /** @param {any} q @param {any} take @param {number} seq @param {Blob} blob @param {number} ms */
  function tqPush(q, take, seq, blob, ms) {
    var st = q.states[take.id];
    if (!st || st.dropping) return;
    if (st.done[seq] === blob.size && !st.pending[seq]) return;
    st.pending[seq] = { blob: blob, ms: ms };
    q.env.device.save(take, seq, blob, ms);
    if (!st.timer) tqPump(q, st);
  }

  /** Sends what is queued now, with the browser's keepalive, without waiting for anything. @param {any} q @param {any} take */
  function tqClosing(q, take) {
    var st = q.states[take.id];
    var h = q.env.half();
    if (!st || !h || !st.started || st.dropping) return;
    var seqs = Object.keys(st.pending).map(Number);
    seqs.sort((a, b) => a - b);
    seqs.forEach(function (seq) {
      var p = st.pending[seq];
      if (!p || !st.links[seq]) return;
      Promise.resolve(h.put(st.take, seq, st.links[seq], p.blob, p.ms, { keepalive: true })).then(
        () => tqLanded(q, st, seq),
        () => {},
      );
    });
  }

  /** Tries now, ignoring a wait; resolves with how many pieces are still unsent. @param {any} q @param {any} take */
  async function tqFlush(q, take) {
    var st = q.states[take.id];
    if (!st) return 0;
    tqStopTimer(st);
    st.failures = 0;
    if (st.active) await st.running;
    await tqPump(q, st);
    return Object.keys(st.pending).length;
  }

  /** The take's server copy and unsent pieces are to be deleted (kept or dropped). @param {any} q @param {any} take */
  function tqDrop(q, take) {
    if (!take || !take.id) return;
    var st = q.states[take.id];
    if (!st) {
      // A take this page load never held: recovered after a reload, or carried with every piece already sent. Its
      // server copy is deleted all the same (the server lets a student delete only their own take, and a second
      // delete changes nothing), and whatever the device still keeps of it is forgotten.
      st = tqState(q, take); // not tqAdd: a newer take of the piece being recorded now stays
      st.started = true;
      tqForgetRows(q, take);
    }
    tqWipePending(q, st);
    st.dropping = true;
    tqStopTimer(st);
    tqPump(q, st);
  }

  /** Forgets every row the device keeps of a take (its unsent pieces from an earlier page load). @param {any} q @param {any} take */
  function tqForgetRows(q, take) {
    try {
      Promise.resolve(q.env.device.scan())
        .then(function (/** @type {any[]} */ rows) {
          (rows || []).forEach(r => r && r.id === take.id && q.env.device.forgetRow(r));
        })
        .catch(function () {});
    } catch (e) {
      /* a device without a store keeps nothing */
    }
  }

  /** Takes over a previous session's take and its unsent pieces. @param {any} q @param {any} take @param {{ seq: number, blob: Blob, ms: number }[]} rows */
  function tqAdopt(q, take, rows) {
    var st = tqAdd(q, take);
    rows.forEach(function (r) {
      st.pending[r.seq] = { blob: r.blob, ms: r.ms };
    });
    tqPump(q, st);
  }

  /** @param {any} q */
  function tqKickAll(q) {
    Object.keys(q.states).forEach(function (id) {
      var st = q.states[id];
      tqStopTimer(st);
      st.failures = 0;
      tqPump(q, st);
    });
  }

  /** @param {any} q @param {any} take */
  function tqStatus(q, take) {
    var st = q.states[take.id];
    if (!st) return { queued: 0, sent: 0, refused: [], started: false, waiting: false };
    return {
      queued: Object.keys(st.pending).length,
      sent: st.sent,
      refused: st.refused.slice(),
      started: st.started,
      waiting: !!st.timer,
    };
  }

  /** @param {{ half: () => any, device: any }} env */
  function create(env) {
    var q = { env: env, states: /** @type {Record<string, any>} */ ({}) };
    return {
      add: (/** @type {any} */ take) => tqAdd(q, take),
      push: (/** @type {any} */ t, /** @type {number} */ seq, /** @type {Blob} */ b, /** @type {number} */ ms) =>
        tqPush(q, t, seq, b, ms),
      closing: (/** @type {any} */ take) => tqClosing(q, take),
      flush: (/** @type {any} */ take) => tqFlush(q, take),
      drop: (/** @type {any} */ take) => tqDrop(q, take),
      adopt: (/** @type {any} */ take, /** @type {any[]} */ rows) => tqAdopt(q, take, rows),
      kickAll: () => tqKickAll(q),
      stopAll: () =>
        Object.keys(q.states).forEach(function (id) {
          tqRemove(q, q.states[id], false);
        }),
      status: (/** @type {any} */ take) => tqStatus(q, take),
      has: (/** @type {string} */ id) => !!q.states[id],
      hasAid: (/** @type {string} */ aid, /** @type {string} */ student) =>
        Object.keys(q.states).some(id => q.states[id].take.aid === aid && q.states[id].take.student === student),
    };
  }

  return { create: create, BATCH: BATCH };
})();

window.TakeSyncQueue = TakeSyncQueue; // bridge until the classic files that read it import it
