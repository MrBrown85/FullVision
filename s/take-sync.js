// @ts-check
/* TakeSync: a take is saved to the server as it is recorded (docs/plans/audio-submissions-plan.md, "A take is saved
   to the server as it is recorded"). The recorder hands each piece to push() and goes on; this file queues, retries
   and sends them (s/take-sync-queue.js) through a half: the Demo half (s/take-sync-demo.js, in memory) in Demo Mode,
   window.TakeSyncLive (s/take-sync-live.js) otherwise. With neither present push() only queues. Nothing here ever
   throws to the recorder, and uploading does not depend on the device's own storage working. The contract every half
   must meet is tests/helpers/take-contract.js.

   TakeSync.as(studentId)            who is signed in (carry() and every take are tied to them)
   TakeSync.begin(aid, { mime })     -> Take { id, aid, mime, student, startedAt }; a newer take for the same student and
                                        piece replaces the older one (one unfinished take per student per piece)
   TakeSync.push(take, seq, blob, ms)  queue piece `seq` (0, 1, 2 ...; `ms` = the length recorded in this piece); returns nothing
   TakeSync.flush(take)              Promise<number>: try now; how many pieces are still unsent
   TakeSync.closing(take)            send what is queued now with keepalive (pagehide, screen lock); returns nothing
   TakeSync.kept(take) / dropped(take)  delete the server copy and the unsent pieces (retried until it is done)
   TakeSync.unfinished(aid)          Promise<{ takeId, pieces, ms, mime, lastAt, elsewhere } | null>
   TakeSync.recover(aid)             Promise<{ blob, mime, ms } | null>: the unbroken run from piece 0
   TakeSync.carry()                  Promise<{ queued, wiped }>: a previous session's unsent pieces for this student are
                                        sent; another student's, a take replaced this session and anything over 24 hours
                                        old are wiped from the device
   TakeSync.status(take)             { queued, sent, refused: [{ seq, code }], started, waiting } (for specs and the like)
   TakeSync.signedOut()              stop sending; unsent pieces stay on the device (24 hours, same student only)
   TakeSync.kick()                   try every queued take now (a live half has arrived, the network is back)
   TakeSync.useDemo(on)              force the Demo half (true), the live half (false), or decide by the address (null)
   TakeSync.lose()                   Demo Mode and specs: the device is lost; its memory and unsent pieces are gone
   unfinished() and recover() reject with Error(code) only for 'network' or 'session_ended'.
   Each device has its own random id (TakeSync.deviceId), made once and kept in the device's own storage, never a
   fingerprint of the device; every take and every call to a half carries it, so `elsewhere` (a piece landed in the
   last 60 seconds) is said only to ANOTHER device: the same phone reopening after the app dropped gets its own take
   back at once (Colin, Dec 1 2026). */
(function () {
  var DAY_MS = 24 * 60 * 60 * 1000;
  var DEVICE_KEY = 'fv-take-device';
  /** @type {string} this page's device id when the device's storage keeps nothing */
  var memoDevice = '';
  var CODES = ['network', 'session_ended'];
  var LIMITS = {
    intervalMs: 10000,
    pieceMaxBytes: 262144,
    maxPieces: 1100,
    elsewhereMs: 60000,
    keepUnsentMs: DAY_MS,
    linkBatch: 60,
    linkLifeMs: 900000,
  };

  function uuid() {
    var c = /** @type {any} */ (globalThis).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID();
    return 'take-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /** This device's id: given (specs), or made once and kept in localStorage; in memory when that fails. @param {any} o */
  function tsDeviceId(o) {
    if (o.deviceId) return String(o.deviceId);
    try {
      var kept = localStorage.getItem(DEVICE_KEY);
      if (kept) return kept;
      var made = uuid();
      localStorage.setItem(DEVICE_KEY, made);
      return made;
    } catch (e) {
      return memoDevice || (memoDevice = uuid());
    }
  }

  /** @param {any} e */
  function refusal(e) {
    var code = e && CODES.indexOf(e.message) >= 0 ? e.message : 'network';
    return new Error(code);
  }

  /** @param {any} c the context: { student, forced, carrying, device, engine, o } */
  function tsIsDemo(c) {
    if (c.forced !== null) return c.forced;
    try {
      return /^#demo-card/i.test(location.hash || '');
    } catch (e) {
      return false;
    }
  }

  /** The half in use, or null when there is none (queue only). @param {any} c */
  function tsHalf(c) {
    var w = /** @type {any} */ (window);
    return tsIsDemo(c) ? (w.TakeSyncDemo && w.TakeSyncDemo.half) || null : w.TakeSyncLive || null;
  }

  /** Runs a recorder-facing call so nothing it does can throw. @param {() => any} fn */
  function quiet(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  }

  /** @param {any} c @param {string} aid @param {{ mime?: string }} [opt] */
  function tsBegin(c, aid, opt) {
    var take = {
      id: uuid(),
      aid: String(aid),
      mime: String((opt && opt.mime) || ''),
      student: c.student,
      startedAt: Date.now(),
      device: c.deviceId,
    };
    quiet(() => c.engine.add(take));
    return take;
  }

  /** @param {any} c @param {any} take @param {number} seq @param {Blob} blob @param {number} [ms] */
  function tsPush(c, take, seq, blob, ms) {
    quiet(function () {
      if (!take || !take.id || !(seq >= 0) || Math.floor(seq) !== seq || !blob || typeof blob.size !== 'number') return;
      c.engine.push(take, seq, blob, ms && ms > 0 ? Math.round(ms) : 0);
    });
  }

  /** Waits for a carry in progress, asks the half, and turns a failure into one of the seam's codes. @param {any} c @param {string} aid @param {'list' | 'read'} call @param {(r: any) => any} shape */
  function tsAsk(c, aid, call, shape) {
    return (c.carrying || Promise.resolve()).then(function () {
      var h = tsHalf(c);
      if (!h) return null;
      return Promise.resolve(h[call](String(aid), c.student, c.deviceId)).then(shape, e => Promise.reject(refusal(e)));
    });
  }

  /** @param {any} r */
  function tsJoined(r) {
    return r && r.pieces && r.pieces.length
      ? { blob: new Blob(r.pieces, { type: r.mime }), mime: r.mime, ms: r.ms }
      : null;
  }

  /** Reads the device's unsent pieces and sorts them into wipe or send. @param {any} c */
  async function tsCarryRows(c) {
    var rows = await c.device.scan();
    var cut = Date.now() - DAY_MS;
    var out = { queued: 0, wiped: 0 };
    /** @type {Record<string, any[]>} */
    var groups = {};
    for (var r of rows) {
      if (c.engine.has(r.id)) continue;
      if (r.student !== c.student || r.at < cut || c.engine.hasAid(r.aid, c.student)) {
        out.wiped++;
        await c.device.forgetRow(r);
      } else (groups[r.id] = groups[r.id] || []).push(r);
    }
    Object.keys(groups).forEach(function (id) {
      var g = groups[id];
      // When it began is when its oldest unsent piece was kept, never now. A carried take never replaces another: if
      // the student began a newer take of the piece meanwhile (another device), that one wins (review, Dec 1 2026).
      var take = {
        id: id,
        aid: g[0].aid,
        mime: g[0].mime,
        student: c.student,
        startedAt: Math.min.apply(
          null,
          g.map((/** @type {any} */ r) => r.at || Date.now()),
        ),
        device: c.deviceId,
        carried: true,
      };
      c.engine.adopt(take, g);
      out.queued += g.length;
    });
    return out;
  }

  /** @param {any} c */
  function tsCarry(c) {
    var p = tsCarryRows(c).catch(() => ({ queued: 0, wiped: 0 }));
    c.carrying = p.then(function () {
      c.carrying = null;
    });
    return p;
  }

  /** @param {any} c @param {string} id */
  function tsAs(c, id) {
    var next = String(id || '');
    if (next !== c.student) c.engine.stopAll();
    c.student = next;
  }

  /** @param {any} c */
  function tsLose(c) {
    c.engine.stopAll();
    return c.device.scan().then((/** @type {any[]} */ rows) => Promise.all(rows.map(r => c.device.forgetRow(r))));
  }

  /** @param {{ store?: any, student?: string, demo?: boolean | null, deviceId?: string }} [opts] */
  function make(opts) {
    var o = opts || {};
    var c = /** @type {any} */ ({
      student: String(o.student || ''),
      forced: o.demo === undefined ? null : o.demo,
      carrying: null,
    });
    // Made the first time it is needed, not as the page loads: a page that never records keeps nothing.
    c.devId = '';
    Object.defineProperty(c, 'deviceId', { get: () => c.devId || (c.devId = tsDeviceId(o)) });
    c.device = window.TakeSyncDevice.make(() => o.store || /** @type {any} */ (window).AudioRecStore);
    c.engine = window.TakeSyncQueue.create({ half: () => tsHalf(c), device: c.device });
    var kept = (/** @type {any} */ take) => quiet(() => c.engine.drop(take));
    return {
      as: (/** @type {string} */ id) => tsAs(c, id),
      begin: (/** @type {string} */ aid, /** @type {any} */ opt) => tsBegin(c, aid, opt),
      push: (/** @type {any} */ t, /** @type {number} */ seq, /** @type {Blob} */ b, /** @type {number} */ ms) =>
        tsPush(c, t, seq, b, ms),
      flush: (/** @type {any} */ take) =>
        Promise.resolve(quiet(() => c.engine.flush(take))).then(
          n => n || 0,
          () => 0,
        ),
      closing: (/** @type {any} */ take) => void quiet(() => c.engine.closing(take)),
      kept: kept,
      dropped: kept,
      unfinished: (/** @type {string} */ aid) => tsAsk(c, aid, 'list', r => r || null),
      recover: (/** @type {string} */ aid) => tsAsk(c, aid, 'read', tsJoined),
      carry: () => tsCarry(c),
      status: (/** @type {any} */ take) => c.engine.status(take),
      signedOut: () => c.engine.stopAll(),
      kick: () => c.engine.kickAll(),
      useDemo: (/** @type {boolean | null} */ on) => {
        c.forced = on;
      },
      lose: () => tsLose(c),
      device: c.device,
      get deviceId() {
        return c.deviceId;
      },
      limits: LIMITS,
    };
  }

  var w = /** @type {any} */ (window);
  w.TakeSyncMake = make;
  w.TakeSync = make();
  if (typeof w.addEventListener === 'function')
    w.addEventListener('online', function () {
      w.TakeSync.kick();
    });
})();

// A module that offers nothing: what it sets on window it sets from inside, as before (rules.mjs, OFFERS_NOTHING).
export {};
