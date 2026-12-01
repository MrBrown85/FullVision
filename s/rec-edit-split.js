// @ts-check
/* rec-edit-split.js — saving Edit a Part with Done (s/rec-edit.js): the part's
   new kept ranges through RecData.updatePart, and when a Split was asked for,
   the second half as a part of its own.

   The data seam has no call that splits a part, and the sound is never
   re-encoded, so the second half is the same sound again: the file is added
   as a new part (RecData.addPart, from the copy kept since this part went up
   or fetched from its address), its kept ranges set to the second half, and
   moved to sit right after the first. Both halves point at one sound; only
   their kept ranges differ. The file is got first, so a part that cannot be
   read changes nothing. */
window.RecEditSplit = (function () {
  'use strict';
  var KEEP_UNDER = 30 * 1024 * 1024; // copies kept for a later split are never bigger than this
  /** @type {Record<string, Blob>} */
  var copies = {};

  /** A part that has just gone up: its file is kept so Split need not fetch it again. @param {string} id @param {Blob | undefined} blob */
  function remember(id, blob) {
    if (blob && blob.size <= KEEP_UNDER) copies[id] = blob;
  }

  /** The part's file. @param {any} R @param {string} id @returns {Promise<Blob>} */
  function fileOf(R, id) {
    if (copies[id]) return Promise.resolve(copies[id]);
    var url = R.urls[id];
    if (!url) return Promise.reject(new Error('unreadable'));
    // The page may not fetch a blob: address back: take the file it stands for (AudioOutput.remember).
    var known = window.AudioOutput && window.AudioOutput.blobOf(url);
    if (known) return Promise.resolve(known);
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error('unreadable');
      return res.blob();
    });
  }

  /** Who comes after a part, so the second half can go in front of them. @param {any} R @param {string} id */
  function nextAfter(R, id) {
    var i = R.rec.parts.findIndex((/** @type {any} */ p) => p.id === id);
    var n = R.rec.parts[i + 1];
    return n ? n.id : null;
  }

  /** Adds the second half. @param {any} R @param {any} E @param {Blob} blob @param {number[][]} keep */
  function addSecond(R, E, blob, keep) {
    var D = window.RecData;
    var before = nextAfter(R, E.id);
    return D.addPart(
      R.aid,
      { blob: blob, mime: E.part.mime, ms: E.part.ms, peaks: E.part.peaks, name: '' },
      function () {},
    ).then(function (/** @type {any} */ np) {
      return D.updatePart(R.aid, np.id, { keep: keep })
        .then(() => D.movePart(R.aid, np.id, before))
        .then(
          () => {
            remember(np.id, blob);
            return np.id;
          },
          function (/** @type {any} */ err) {
            D.deletePart(R.aid, np.id).then(null, function () {});
            throw err;
          },
        );
    });
  }

  /** Saves what the edit changed. @param {any} R @param {any} E @returns {Promise<any>} */
  function save(R, E) {
    var D = window.RecData;
    var part = /** @type {any} */ ({ id: E.id, name: E.part.name, ms: E.part.ms, keep: E.keep });
    if (E.split == null) return D.updatePart(R.aid, E.id, { keep: E.keep });
    var halves = window.RecordingModel.split(part, E.split);
    if (halves.length < 2) return D.updatePart(R.aid, E.id, { keep: E.keep });
    return fileOf(R, E.id).then(blob =>
      addSecond(R, E, blob, halves[1].keep).then((/** @type {string} */ second) =>
        D.updatePart(R.aid, E.id, { keep: halves[0].keep }).then(null, function (/** @type {any} */ err) {
          D.deletePart(R.aid, second).then(null, function () {});
          throw err;
        }),
      ),
    );
  }

  return { save: save, remember: remember };
})();
