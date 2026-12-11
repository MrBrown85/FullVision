// @ts-check
/* rec-file-read.js — reading a chosen audio file on the device before it goes
   up (docs/plans/audio-submissions-plan.md, slice A3): its length and the bars
   of its sound from AudioPeaks. A file the device cannot decode still goes up
   with flat bars and the length its media element reports. A video keeps only
   its sound: where the device can decode it the sound becomes a WAV and the
   picture is never stored; where it cannot, the student is told to export the
   sound. A webm or mp4 with no picture in it is audio and goes up as it is.

   read(file, kind) resolves with { blob, mime, ms, peaks } and rejects with an
   Error whose message is 'video', 'unreadable' or 'big'. */
export const RecFileRead = (function () {
  'use strict';
  var FLAT = 20;
  var BARS = 240;
  var WAIT = 8000;
  var SLOW = 10000;

  /** @param {string} message */
  function fail(message) {
    return new Error(message);
  }

  /** What a media element knows of a file: { ms, picture } or null when it cannot open it. @param {Blob} file @param {'audio' | 'video'} tag @returns {Promise<{ ms: number, picture: boolean } | null>} */
  function probe(file, tag) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var el = /** @type {HTMLVideoElement} */ (document.createElement(tag));
      var done = false;
      /** @param {{ ms: number, picture: boolean } | null} v */
      function end(v) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        el.removeAttribute('src');
        try {
          el.load();
        } catch (e) {
          /* gone */
        }
        URL.revokeObjectURL(url);
        resolve(v);
      }
      var timer = setTimeout(() => end(null), WAIT);
      el.preload = 'metadata';
      el.muted = true;
      el.onloadedmetadata = function () {
        var d = el.duration;
        end({ ms: isFinite(d) && d > 0 ? Math.round(d * 1000) : 0, picture: tag === 'video' && el.videoWidth > 0 });
      };
      el.onerror = () => end(null);
      el.src = url;
    });
  }

  /** A file the device cannot decode, or is slow to: flat bars and the length its media element reports. @param {File} file @param {string} mime */
  function flat(file, mime) {
    return probe(file, 'audio').then(function (info) {
      if (!info || !info.ms) throw fail('unreadable');
      return { blob: file, mime: mime, ms: info.ms, peaks: new Array(48).fill(FLAT) };
    });
  }

  /** The file as it is: decoded for its bars. A decode that fails, or that has not answered in SLOW ms (a device can leave one waiting), gives flat bars instead. @param {File} file */
  function asIs(file) {
    var mime = window.RecFileKind.mimeOf(file);
    return new Promise(function (resolve, reject) {
      var done = false;
      /** @param {Promise<any>} p */
      var settle = p =>
        p.then(
          v => {
            if (!done) resolve(v);
            done = true;
          },
          e => {
            if (!done) reject(e);
            done = true;
          },
        );
      var timer = setTimeout(() => !done && settle(flat(file, mime)), SLOW);
      window.AudioPeaks.fromBlob(file, BARS).then(
        p => {
          clearTimeout(timer);
          if (!done) {
            done = true;
            resolve({ blob: file, mime: mime, ms: p.ms, peaks: p.peaks });
          }
        },
        () => {
          clearTimeout(timer);
          if (!done) settle(flat(file, mime));
        },
      );
    });
  }

  /** The sound of a video, as a WAV. @param {File} file */
  function soundOf(file) {
    return window.AudioPeaks.decode(file).then(
      function (buf) {
        var p = window.AudioPeaks.fromBuffer(buf, BARS);
        var blob = window.AudioPeaks.wav(buf);
        if (blob.size > window.RecFileKind.MAX) throw fail('big');
        return { blob: blob, mime: 'audio/wav', ms: p.ms, peaks: p.peaks };
      },
      function () {
        throw fail('video');
      },
    );
  }

  /** @param {File} file @param {string} kind audio | video @returns {Promise<{ blob: Blob, mime: string, ms: number, peaks: number[] }>} */
  function read(file, kind) {
    if (kind !== 'video') return asIs(file);
    return probe(file, 'video').then(info => (info && !info.picture && info.ms ? asIs(file) : soundOf(file)));
  }

  return { read: read, probe: probe, flat: flat };
})();

window.RecFileRead = RecFileRead; // bridge until the classic files that read it import it
