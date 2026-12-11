// @ts-check
/* grader-transcript-run.js — making a transcript on this computer (A10b; board 38). The sound of each part is
   read from RecordingData.openPart as a Blob (the page's policy does not let a script read a blob: address),
   handed to the engine (shared/transcribe.js → Transcriber), and the finished words saved through
   RecordingData.saveTranscript for the teacher only. Nothing here calls a server: the sound and the words stay
   on this device until the teacher's own submission record saves the text.

   GraderTranscriptRun.make(s, lang, onProgress) → Promise<RecTranscript>; rejects with an Error whose
   message is a plain sentence for the screen and whose `code` is the engine's (or 'audio'). */
export const GraderTranscriptRun = (function () {
  'use strict';

  /** @param {string} code */
  function problem(code) {
    var T = window.Transcriber;
    var e = /** @type {any} */ (
      new Error(T && T.message ? T.message(code) : "We can't make a transcript on this device.")
    );
    e.code = code;
    return e;
  }

  /** The sound of one part as a Blob. A part's address that is only an object URL cannot be read here: the
      sentence says so plainly. @param {string} cid @param {any} part @returns {Promise<Blob>} */
  function blobOf(cid, part) {
    return window.RecordingData.openPart(cid, part).then(
      function (/** @type {any} */ opened) {
        var got = opened.blob
          ? Promise.resolve(opened.blob)
          : fetch(opened.url).then(function (res) {
              if (!res.ok) throw new Error('read');
              return res.blob();
            });
        var release = function () {
          if (opened.release) opened.release();
        };
        return got.then(
          function (b) {
            release();
            return b;
          },
          function () {
            release();
            throw problem('audio');
          },
        );
      },
      function () {
        throw problem('audio');
      },
    );
  }

  /** Whether this device can try at all. */
  function can() {
    return !!(window.Transcriber && window.Transcriber.supported());
  }

  /** @param {any} s the open recording @param {string} lang @param {(p:any) => void} onProgress */
  function make(s, lang, onProgress) {
    if (!can()) return Promise.reject(problem('unsupported'));
    var parts = s.fullParts || s.parts;
    return Promise.all(
      parts.map(function (/** @type {any} */ p) {
        return blobOf(s.cid, p).then(function (blob) {
          return { id: p.id, name: p.name, blob: blob, keep: p.keep, ms: p.ms };
        });
      }),
    ).then(function (list) {
      return window.Transcriber.run(list, { lang: lang, by: 'teacher', onProgress: onProgress });
    });
  }

  function stop() {
    if (window.Transcriber) window.Transcriber.cancel();
  }

  /** @param {any} s @param {any} t */
  function save(s, t) {
    return window.RecordingData.saveTranscript(s.cid, s.aid, s.sid, t);
  }

  return { make: make, stop: stop, save: save, can: can, problem: problem };
})();

window.GraderTranscriptRun = GraderTranscriptRun; // bridge until the classic files that read it import it
