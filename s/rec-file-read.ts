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
  const FLAT = 20;
  const BARS = 240;
  const WAIT = 8000;
  const SLOW = 10000;

  function fail(message: string) {
    return new Error(message);
  }

  /**
   * What a media element knows of a file: { ms, picture } or null when it cannot open it.
   **/
  function probe(file: Blob, tag: 'audio' | 'video'): Promise<{ ms: number; picture: boolean } | null> {
    return new Promise(function (resolve) {
      const url = URL.createObjectURL(file);
      const el = document.createElement(tag) as HTMLVideoElement;
      let done = false;
      function end(v: { ms: number; picture: boolean } | null) {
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
      const timer = setTimeout(() => end(null), WAIT);
      el.preload = 'metadata';
      el.muted = true;
      el.onloadedmetadata = function () {
        const d = el.duration;
        end({ ms: isFinite(d) && d > 0 ? Math.round(d * 1000) : 0, picture: tag === 'video' && el.videoWidth > 0 });
      };
      el.onerror = () => end(null);
      el.src = url;
    });
  }

  /**
   * A file the device cannot decode, or is slow to: flat bars and the length its media element reports.
   **/
  function flat(file: File, mime: string) {
    return probe(file, 'audio').then(function (info) {
      if (!info || !info.ms) throw fail('unreadable');
      return { blob: file, mime: mime, ms: info.ms, peaks: new Array(48).fill(FLAT) };
    });
  }

  /** The file as it is: decoded for its bars. A decode that fails, or that has not answered in SLOW ms (a device can leave one waiting), gives flat bars instead.*/
  function asIs(file: File) {
    const mime = window.RecFileKind.mimeOf(file);
    return new Promise<{ blob: Blob; mime: string; ms: number; peaks: number[] }>(function (resolve, reject) {
      let done = false;
      const settle = (p: Promise<{ blob: Blob; mime: string; ms: number; peaks: number[] }>) =>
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
      const timer = setTimeout(() => !done && settle(flat(file, mime)), SLOW);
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

  /** The sound of a video, as a WAV.*/
  function soundOf(file: File) {
    return window.AudioPeaks.decode(file).then(
      function (buf) {
        const p = window.AudioPeaks.fromBuffer(buf, BARS);
        const blob = window.AudioPeaks.wav(buf);
        if (blob.size > window.RecFileKind.MAX) throw fail('big');
        return { blob: blob, mime: 'audio/wav', ms: p.ms, peaks: p.peaks };
      },
      function () {
        throw fail('video');
      },
    );
  }

  /**
   *@param kind audio | video
   **/
  function read(file: File, kind: string): Promise<{ blob: Blob; mime: string; ms: number; peaks: number[] }> {
    if (kind !== 'video') return asIs(file);
    return probe(file, 'video').then(info => (info && !info.picture && info.ms ? asIs(file) : soundOf(file)));
  }

  return { read: read, probe: probe, flat: flat };
})();

window.RecFileRead = RecFileRead; // bridge until the classic files that read it import it
