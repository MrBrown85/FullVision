// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-transcript-run.js — writing out a recording on this device only
   (slice A10; shared/transcribe.js is the engine). Nothing here calls a
   server: the engine reads the sound already on this device and the words
   stay in memory until the student sends them.

   The engine decodes each part from a Blob. The page's policy does not let
   a script read a blob: address, so the address RecData.urls gives for a part
   recorded or added on this page is no use to it. Every part this page puts up
   (RecData.addPart) is kept here as the Blob it was, in memory, for this visit,
   but the registry comes first: AudioOutput.blobOf(url) gives the file behind
   an object URL the page already holds (Demo Mode's sample parts too).
   A part that comes back from the server has an https address the engine can
   fetch. A part that is neither is left out and said so. */
/** One part as the transcript engine is given it: its sound is a file or an address (neither when it is missing). */
/** One report of how the run is going: the tools coming down (stage 'model') or the part being written (stage 'part'). */
export interface RecTrProgress {
  stage: string;
  label?: string;
  total?: number;
  loaded?: number;
  index?: number;
  count?: number;
}

export interface RecTrPart {
  id: string;
  name: string;
  keep: number[][];
  ms: number;
  blob?: Blob;
  url?: string;
}

export const RecTranscriptRun = (function () {
  'use strict';
  let blobs: Record<string, Blob> = {};

  /** Remembers the Blob of every part this page puts up. Called once, when the page loads. */
  function watch() {
    const d = window.RecData;
    if (!d || typeof d.addPart !== 'function' || d.addPart.__watched) return;
    const add = d.addPart;
    d.addPart = function (aid: string, file: { blob?: Blob } | null | undefined) {
      const out = add.apply(d, arguments);
      Promise.resolve(out).then(
        function (part: RecPart) {
          if (part && part.id && file && file.blob) blobs[part.id] = file.blob;
        },
        function () {
          /* the upload failed: nothing to keep */
        },
      );
      return out;
    };
    d.addPart.__watched = true;
  }

  /** The parts, each with the sound the engine can read: the Blob, or an address it may fetch.*/
  function partsFor(R: RecScreen) {
    return R.rec.parts.map(function (p) {
      const url = (R.urls && R.urls[p.id]) || '';
      const out = { id: p.id, name: p.name || '', keep: p.keep, ms: p.ms };
      const O = window.AudioOutput;
      const file = (O && O.blobOf && url && O.blobOf(url)) || blobs[p.id];
      if (file) return Object.assign(out, { blob: file });
      if (url && url.indexOf('blob:') !== 0) return Object.assign(out, { url: url });
      return out;
    });
  }

  /** Parts the engine has no sound for.*/
  function missing(parts: RecTrPart[]) {
    return parts.filter(p => !p.blob && !p.url).length;
  }

  /**
   * Starts a transcript. Rejects with the engine's error (its `code` and a plain sentence).
   **/
  function go(parts: RecTrPart[], lang: string, onProgress: (p: RecTrProgress) => void) {
    const T = window.Transcriber;
    if (!T || !T.supported()) {
      return Promise.reject(Object.assign(new Error(T ? T.message('unsupported') : ''), { code: 'unsupported' }));
    }
    return T.run(parts, { lang: lang, by: 'students', onProgress: onProgress });
  }

  /** Stops a run in progress. */
  function cancel() {
    const T = window.Transcriber;
    if (T) T.cancel();
  }

  /** Lets go of every Blob: the student signed out. */
  function forget() {
    blobs = {};
  }

  watch();
  return { partsFor: partsFor, missing: missing, go: go, cancel: cancel, forget: forget, watch: watch };
})();

window.RecTranscriptRun = RecTranscriptRun; // bridge until the classic files that read it import it
