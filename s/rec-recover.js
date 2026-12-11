// @ts-check
/* rec-recover.js — a take found again, and who it belongs to (docs/plans/audio-submissions-plan.md, "A take is saved
   to the server as it is recorded"; docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md). The other half of
   s/rec-safety.js, behind the `recordings` flag; nothing here is ever shown beyond the existing Recording Stopped
   screen it leads to.

   restore(S, R)  the take this student left on this piece, when AudioRecorder kept none on the device: TakeSync's
                  unsent pieces on the device joined with the server's unbroken run (s/rec-safety.js says which wins).
                  Written to the device under its own key, so s/rec-flow.js shows it as any take a crash left.
   seen(S)        each draw: a student signed in is told to TakeSync, and carry() runs once per sign-in.
   signOut(S)     the page's state is replaced (a sign-out): see s/rec-safety.js. Resolves once its pieces are handed
                  over; s/rec.js then wipes AudioRecorder's own copies, which the server has or TakeSync keeps. */
export const RecRecover = (function () {
  'use strict';
  var Safe = window.RecSafety;

  /** @param {any[]} rows @param {number} from the unbroken run of rows from piece `from` */
  function runFrom(rows, from) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].seq < from) continue;
      if (rows[i].seq !== from + out.length) break;
      out.push(rows[i]);
    }
    return out;
  }

  /** @param {any[]} rows */
  function msOf(rows) {
    return rows.reduce((n, r) => n + (Number(r.ms) || 0), 0);
  }

  /** This student's newest take of the piece among TakeSync's unsent pieces on the device: { id, rows } or null. @param {any} t @param {string} student @param {string} aid */
  function deviceTake(t, student, aid) {
    return Promise.resolve(Safe.calm(() => t.device.scan()) || []).then(
      function (/** @type {any[]} */ all) {
        /** @type {Record<string, any[]>} */
        var by = {};
        (all || []).forEach(function (r) {
          if (r.student === student && r.aid === aid) (by[r.id] = by[r.id] || []).push(r);
        });
        var ids = Object.keys(by);
        if (!ids.length) return null;
        var newest = (/** @type {string} */ id) =>
          Math.max.apply(
            null,
            by[id].map(r => r.at || 0),
          );
        ids.sort((a, b) => newest(b) - newest(a));
        return { id: ids[0], rows: by[ids[0]].sort((a, b) => a.seq - b.seq) };
      },
      () => null,
    );
  }

  /** The server's unbroken run of this student's take: { id, n, blob, mime, ms } (n -1: its count is unsure) or null. A take going on another device now is not offered. @param {any} t @param {string} aid */
  function serverTake(t, aid) {
    var ask = Promise.resolve(t.unfinished(aid)).then(function (u) {
      if (!u || u.elsewhere || !u.pieces) return null;
      return Promise.resolve(t.recover(aid)).then(function (r) {
        if (!r || !r.blob) return null;
        var got = { id: String(u.takeId), n: u.pieces, blob: r.blob, mime: r.mime, ms: r.ms };
        if (r.ms === u.ms) return got;
        // A piece landed between the two answers: asked once more, else the server's run is taken alone.
        return Promise.resolve(t.unfinished(aid)).then(function (again) {
          got.n = again && String(again.takeId) === got.id && again.ms === r.ms ? again.pieces : -1;
          return got;
        });
      });
    });
    return Safe.inTime(ask, null);
  }

  /** Which take comes back, joined: { id, blob, mime, ms } or null. @param {any} dev @param {any} srv */
  function choose(dev, srv) {
    if (dev && srv && dev.id === srv.id && srv.n >= 0) {
      var tail = runFrom(dev.rows, srv.n);
      var blobs = [srv.blob].concat(tail.map(r => r.blob));
      return { id: srv.id, blob: new Blob(blobs, { type: srv.mime }), mime: srv.mime, ms: srv.ms + msOf(tail) };
    }
    var own = dev ? runFrom(dev.rows, 0) : [];
    if (own.length) {
      var mime = own[0].mime;
      return {
        id: dev.id,
        blob: new Blob(
          own.map(r => r.blob),
          { type: mime },
        ),
        mime: mime,
        ms: msOf(own),
      };
    }
    return srv ? { id: srv.id, blob: srv.blob, mime: srv.mime, ms: srv.ms } : null;
  }

  /** @param {any} S @param {any} R @returns {Promise<string>} the take's key on the device, or '' */
  function restore(S, R) {
    var t = Safe.T();
    var student = S && S.page && S.page.student ? String(S.page.student.id) : '';
    if (!t || !student) return Promise.resolve('');
    var aid = String(R.aid);
    return deviceTake(t, student, aid)
      .then(dev => serverTake(t, aid).then(srv => choose(dev, srv)))
      .then(function (got) {
        if (!got || !got.ms || !got.blob.size) return '';
        var key = Safe.prefixOf(student, aid) + got.id;
        return window.AudioRecStore.put(key, 0, got.blob, got.mime, got.ms).then(ok => (ok ? key : ''));
      })
      .catch(() => '');
  }

  /** TakeSync's unsent pieces older than 24 hours are wiped, of any student. */
  function sweep() {
    var t = Safe.T();
    if (!t) return Promise.resolve();
    var cut = Date.now() - Safe.DAY_MS;
    return Promise.resolve(Safe.calm(() => t.device.scan()) || [])
      .then(function (/** @type {any[]} */ rows) {
        return Promise.all((rows || []).filter(r => !(r.at >= cut)).map(r => t.device.forgetRow(r)));
      })
      .then(
        () => undefined,
        () => undefined,
      );
  }

  /** After each draw: who is signed in, told to TakeSync once. @param {any} S */
  function seen(S) {
    var t = Safe.T();
    var who = Safe.who;
    if (!t || !S || !S.page || !S.page.student) return;
    if (!who.swept) {
      who.swept = true;
      sweep();
    }
    var id = String(S.page.student.id || '');
    if (!id || id === who.student) return;
    // Another of this session's classes is the same student: nothing of theirs is wiped.
    var same = !!who.student && (S.page.classes || []).some((/** @type {any} */ c) => c.enrollmentId === who.student);
    who.turn++;
    who.student = id;
    Safe.calm(function () {
      t.useDemo(!!S.demo);
      t.as(id);
      if (!same) t.carry();
    });
  }

  /** The page's state is being replaced: a recording going stops and its pieces are handed over. @param {any} old */
  function signOut(old) {
    var t = Safe.T();
    var who = Safe.who;
    var turn = ++who.turn;
    who.student = '';
    var R = old && old.rec;
    var live = R && R.live;
    if (R) R.live = null;
    var stopped = Promise.resolve();
    if (live && live.handle)
      stopped = Promise.resolve(live.handle.stop()).then(
        () => Safe.end(live),
        () => Safe.end(live),
      );
    Safe.open()
      .filter((/** @type {any} */ l) => l !== live)
      .forEach((/** @type {any} */ l) => Safe.send(l));
    return stopped.then(function () {
      if (t && who.turn === turn) Safe.calm(() => t.signedOut());
      return sweep();
    });
  }

  return { restore: restore, seen: seen, signOut: signOut, sweep: sweep, choose: choose, runFrom: runFrom };
})();

window.RecRecover = RecRecover; // bridge until the classic files that read it import it
