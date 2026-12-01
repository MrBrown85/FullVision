// @ts-check
/* rec-actions.js — the presses on Your Recording that change something: open a
   part's sheet, rename, move up or down (by tap, by arrow key or by the
   handle's drag), record it again, delete, send, unsend, play, change the
   speed or the script's size. Each asks s/rec-data.js, then draws the screen
   again from what it answers. A refusal is said in plain words on the screen
   (`R.msg`), never lost. */
window.RecActions = (function () {
  'use strict';
  var WORDS = {
    locked: 'This recording has already been sent. Unsend it to change it.',
    not_yours: 'Only the person who recorded a part can change its sound.',
    not_ready: 'Recordings are not ready on this page yet. Try again later.',
    nothing_to_send: 'Record something first, then send it.',
  };

  /** @param {any} R @param {any} err */
  function said(R, err) {
    var code = (err && err.message) || '';
    R.msg = /** @type {any} */ (WORDS)[code] || 'That did not work. Try again.';
    window.RecStudent.paint();
  }

  /** Runs a data call, then draws again from the server's side. @param {any} R @param {() => Promise<any>} call */
  function run(R, call) {
    R.msg = '';
    return call().then(
      () => window.RecStudent.reload(R),
      (/** @type {any} */ err) => said(R, err),
    );
  }

  /** @param {any} R @param {string} id */
  function partIndex(R, id) {
    return R.rec.parts.findIndex((/** @type {any} */ p) => p.id === id);
  }

  /** @param {any} R @param {string} key */
  function sourceFor(R, key) {
    var M = window.RecordingModel;
    var P = window.RecPlay;
    if (key === 'all') {
      return { segments: M.segments(R.rec.parts), urlOf: (/** @type {any} */ p) => R.urls[p.id] };
    }
    if (key.indexOf('part:') === 0) {
      var p = R.rec.parts[partIndex(R, key.slice(5))];
      return P.oneSource(p, R.urls);
    }
    var t = key === 'take' ? R.take : R.saved;
    return P.oneSource({ id: key, ms: t.ms, keep: [[0, t.ms]] }, /** @type {any} */ ({ [key]: t.url }));
  }

  /** @param {any} R @param {string} key */
  function play(R, key) {
    window.RecPlay.toggle(key, () => sourceFor(R, key));
  }

  /** Moves a part to just before another (null is the end). @param {any} R @param {string} id @param {string | null} before */
  function moveTo(R, id, before) {
    return run(R, () => window.RecData.movePart(R.aid, id, before));
  }

  /** One step up or down. @param {any} R @param {string} id @param {number} dir */
  function step(R, id, dir) {
    var parts = R.rec.parts;
    var i = partIndex(R, id);
    var j = i + dir;
    if (i < 0 || j < 0 || j >= parts.length) return;
    var before = dir < 0 ? parts[j].id : parts[j + 1] ? parts[j + 1].id : null;
    return moveTo(R, id, before);
  }

  /** @param {any} R @param {string} id */
  function openSheet(R, id) {
    R.sheet = id;
    R.sheetAsk = '';
    R.renaming = '';
    window.RecStudent.paint('#sp-rec-sheet-title');
  }

  function closeSheet(/** @type {any} */ R) {
    var id = R.sheet;
    R.sheet = '';
    R.sheetAsk = '';
    window.RecStudent.paint('[data-act="rec-sheet"][data-part="' + id + '"]');
  }

  /** @param {any} R */
  function startRename(R) {
    R.renaming = R.sheet;
    R.sheet = '';
    window.RecStudent.paint('#sp-rec-name');
    var box = /** @type {HTMLInputElement | null} */ (document.getElementById('sp-rec-name'));
    if (box) box.select();
  }

  /** The new name, from the box in the row. @param {any} R */
  function saveName(R) {
    var box = /** @type {HTMLInputElement | null} */ (document.getElementById('sp-rec-name'));
    var id = R.renaming;
    R.renaming = '';
    if (!box || !id) return window.RecStudent.paint();
    var name = box.value.trim().slice(0, 30);
    return run(R, () => window.RecData.updatePart(R.aid, id, { name: name }));
  }

  /** Record It Again on a saved part: the new take takes its place. @param {any} S @param {any} R */
  function redo(S, R) {
    R.replacing = R.sheet;
    R.sheet = '';
    window.RecFlow.begin(S, R, false);
  }

  /** @param {any} R */
  function remove(R) {
    var id = R.sheet;
    R.sheet = '';
    R.sheetAsk = '';
    window.RecPlay.stop();
    return run(R, () => window.RecData.deletePart(R.aid, id));
  }

  /** Send Recording. @param {any} R */
  function send(R) {
    window.RecPlay.stop();
    R.msg = '';
    var opts = window.RecTranscript ? window.RecTranscript.sendOpts(R) : {};
    return window.RecData.send(R.aid, opts).then(
      function (/** @type {any} */ rec) {
        if (window.RecTranscript) window.RecTranscript.clear(R);
        R.rec = rec;
        R.step = 'done';
        window.RecStudent.paint('#sp-rec-title');
      },
      (/** @type {any} */ err) => said(R, err),
    );
  }

  /** Unsend: the recording is the student's again. @param {any} R */
  function unsend(R) {
    return window.RecData.unsend(R.aid).then(
      function () {
        R.step = 'home';
        return window.RecStudent.reload(R);
      },
      (/** @type {any} */ err) => said(R, err),
    );
  }

  /** The speed button: 1× and 1.5×. @param {Element} el */
  function speed(el) {
    var r = window.RecPlay.setRate(window.RecPlay.rate() === 1 ? 1.5 : 1);
    el.textContent = r === 1 ? '1×' : '1.5×';
    el.setAttribute('aria-label', 'Playback speed, ' + (r === 1 ? '1 time' : '1.5 times'));
  }

  /** A failed upload: again, or let go of it. @param {any} S @param {any} R @param {string} id @param {boolean} again */
  function upload(S, R, id, again) {
    var up = (R.uploads || []).filter((/** @type {any} */ u) => u.id === id)[0];
    if (!up) return;
    if (again) {
      up.failed = false;
      window.RecStudent.paint();
      return window.RecFlow.upload(S, R, up);
    }
    window.RecFlow.drop(up.take);
    R.uploads = R.uploads.filter((/** @type {any} */ u) => u !== up);
    window.RecStudent.paint();
  }

  return {
    play: play,
    step: step,
    moveTo: moveTo,
    openSheet: openSheet,
    closeSheet: closeSheet,
    startRename: startRename,
    saveName: saveName,
    redo: redo,
    remove: remove,
    send: send,
    unsend: unsend,
    speed: speed,
    upload: upload,
    partIndex: partIndex,
  };
})();
