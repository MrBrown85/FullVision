// @ts-check
/* rec-file-squeeze.js — a recording made smaller on the student's device before it goes up
   (docs/plans/audio-submissions-plan.md, slice A12; the board's call 8; artboard 9's row).

   Two places use it:
   - A chosen audio or video file (s/rec-file.js asks `classify` and `read`). A WAV or AIFF is squeezed to Opus
     by AudioSqueeze (shared/audio-squeeze.js) a slice at a time on any device, so it is no longer held to
     100 MB (over 3 hours it is refused from its header). Anything else (MP3, M4A, AAC, Ogg, FLAC, a video's
     sound) is squeezed only on a larger device: on a phone or tablet it is never decoded whole, and goes up as
     it is, with flat bars.
   - A take the device recorded in something other than Opus, an older iPhone's AAC (s/rec-flow.js asks
     `take` before the upload): squeezed after Stop on a larger device; on a phone or tablet it goes up as
     recorded. A take already in Opus is left exactly as it was recorded. Nothing stored is squeezed again.

   The student is never held up: if squeezing cannot be done here, fails, stalls, is stopped with Send the
   Original, would need more memory than the device can safely give, or makes the file bigger, the original
   goes up as it is, with flat bars (to 100 MB; over that the plain sentence of s/rec-file-kind.js).

   The row (artboard 9) keeps the part's number, the file's name and the size it started at, and says under
   its bar what is happening: Making It Smaller, with a percentage and Send the Original, then Uploading. */
import { esc } from '../shared/html.ts';

import type { StudentPageState } from './student.ts';
import type { RecUpload } from './rec-flow.ts';
export const RecFileSqueeze = (function () {
  'use strict';
  /** The types the bucket student-audio takes (supabase/functions/_shared/audio-check.ts, AUDIO_TYPES). */
  var STORED =
    'audio/webm audio/ogg audio/mp4 audio/x-m4a audio/mpeg audio/wav audio/x-wav audio/wave audio/aac audio/flac audio/x-flac'.split(
      ' ',
    );
  var S: StudentPageState | null = null;

  function sqOn() {
    return !!(window.AudioSqueeze && window.AudioSqueeze.supported());
  }

  /** What a chosen file is: as RecFileKind says, except that a file this device can squeeze is not too big yet.*/
  function sqClassify(file: File) {
    var K = window.RecFileKind;
    var c = K.classify(file);
    if (c.kind !== 'big' || !sqOn()) return c;
    return K.classify({ name: file.name, type: file.type, size: 1 });
  }

  function sqMark(up: RecUpload, stage: string, ctl: AbortController | null) {
    up.squeeze = { stage: stage, ctl: ctl };
    up.progress = 0;
    window.RecStudent.paint();
  }

  /** The bar and percentage, without a repaint.*/
  function sqMeter(up: RecUpload) {
    var pct = Math.trunc((up.progress || 0) * 100);
    var bar = document.querySelector('[data-meter="' + up.id + '"]');
    if (bar) (bar as HTMLElement).style.width = pct + '%';
    if (bar && bar.parentElement) bar.parentElement.setAttribute('aria-valuenow', String(pct));
    var num = document.querySelector('[data-pct="' + up.id + '"]');
    if (num) num.textContent = pct + '%';
  }

  /** A file ready to go up: the sound, its type, its length and its bars. */
  type SqPrepared = { blob: Blob; mime: string; ms: number; peaks: number[] };
  /** A WAV or AIFF header, as AudioSqueeze.headerOf reads it. */
  type SqHeader = NonNullable<Awaited<ReturnType<typeof AudioSqueeze.headerOf>>>;

  /**
   * Squeezes `blob`; null when the original should go up instead.
   **/
  function sqRun(up: RecUpload, blob: Blob, always: boolean) {
    var ctl = new AbortController();
    sqMark(up, 'squeeze', ctl);
    return window.AudioSqueeze.squeeze(blob, {
      signal: ctl.signal,
      always: always,
      onProgress: function (f) {
        up.progress = f;
        sqMeter(up);
      },
    }).then(
      function (res) {
        sqMark(up, 'upload', null);
        return res;
      },
      function () {
        sqMark(up, 'upload', null);
        return null;
      },
    );
  }

  function sqNo(why: string) {
    return Promise.reject(new Error(why));
  }

  /**
   * Over 100 MB and not squeezed. A sound file a phone or iPad was not allowed to decode says to send it from a
   * computer; anything else (a WAV, a file nothing can read) gets the 100 MB sentence.
   **/
  function sqTooBig(file: File, phone: boolean) {
    if (!phone) return sqNo('big');
    var Q = window.AudioSqueeze;
    return window.RecFileRead.probe(file, 'audio').then(function (info) {
      return sqNo(!info || !info.ms ? 'big' : Q && Q.isIpad && Q.isIpad() ? 'ipad' : 'phone');
    });
  }

  /**
   * The file as it is, with flat bars: never decoded whole. Its length from its WAV header, or else its media
   * element. Over 100 MB it cannot go up: a compressed file on a phone or iPad says to send it from a computer.
   **/
  function sqAsIs(file: File, kind: string, h: SqHeader | null): Promise<SqPrepared> {
    var K = window.RecFileKind;
    var Q = window.AudioSqueeze;
    var small = !Q || !Q.small || Q.small();
    if (file.size > K.MAX) return sqTooBig(file, !h && small);
    var mime = K.mimeOf(file);
    if (h)
      return Promise.resolve({
        blob: file,
        mime: mime,
        ms: Math.round((h.frames / h.rate) * 1000),
        peaks: new Array(48).fill(20),
      });
    if (kind !== 'video') return window.RecFileRead.flat(file, mime);
    // A video goes up only when there is no picture in it: then it is a sound file with a video's name.
    return window.RecFileRead.probe(file, 'video').then(function (info) {
      if (!info || info.picture || !info.ms) throw new Error('video');
      return window.RecFileRead.flat(file, mime);
    });
  }

  /**
   * A chosen file, ready to go up. A WAV or AIFF is squeezed a slice at a time on any device (over 3 hours it is
   * refused from its header). Anything else is squeezed only on a larger device; on a phone or tablet it goes up
   * as it is. Whatever is not squeezed goes up as it is, with flat bars (sqAsIs). Rejects with an Error whose
   * message names the refusal: 'big', 'long', 'phone', 'ipad', 'video' or 'unreadable'.
   *@param kind audio | video
   */
  function sqRead(up: RecUpload, file: File, kind: string) {
    var K = window.RecFileKind;
    var Q = window.AudioSqueeze;
    up.what = file.name + ' · ' + K.sizeText(file.size);
    if (!sqOn()) return sqAsIs(file, kind, null);
    return Q.headerOf(file).then(function (h) {
      if (h && (h.frames / h.rate) * 1000 > Q.MAX_MS) return sqNo('long');
      if (!h && Q.small()) return sqAsIs(file, kind, null);
      var always = kind === 'video' || STORED.indexOf(K.mimeOf(file)) < 0;
      return sqRun(up, file, always).then(res => res || sqAsIs(file, kind, h));
    });
  }

  /** A take not in Opus, squeezed before it goes up on a larger device; on a phone or tablet it goes up as it is.*/
  function sqTake(up: RecUpload) {
    var t = up.take;
    var Q = window.AudioSqueeze;
    if (!t || !t.blob || !t.key || !sqOn() || Q.isOpus(t.mime) || Q.small()) return Promise.resolve();
    up.what = window.RecFileKind.sizeText(t.blob.size);
    // always: a take is squeezed for one format, not for size (the recorder already made it 32 kbps, so Opus is
    // about the same size and the bigger rule would keep nearly every AAC take as it was).
    return sqRun(up, t.blob, true).then(function (res) {
      if (!res) return;
      t!.blob = res.blob;
      t!.mime = res.mime;
    });
  }

  /** The row of a part being made smaller, then going up (artboard 9).*/
  function sqRowHtml(u: RecUpload) {
    var U = window.RecUi;
    var pct = Math.trunc((u.progress || 0) * 100);
    var small = u.squeeze!.stage === 'squeeze';
    var doing = small ? 'Making It Smaller' : 'Uploading';
    return (
      '<li class="sp-rec-row sp-rec-uploading sp-rec-squeezing" data-up="' +
      esc(u.id) +
      '"><div class="sp-rec-up-top"><span class="sp-rec-up-icon">' +
      U.icon('up', 20, 2) +
      '</span><span class="sp-rec-row-words"><span class="sp-rec-row-name">' +
      esc('Part ' + u.n) +
      '</span><span class="sp-rec-row-line">' +
      esc(u.what || '') +
      '</span></span><span class="sp-rec-pct" data-pct="' +
      esc(u.id) +
      '">' +
      pct +
      '%</span></div><div class="sp-rec-meter" role="progressbar" aria-label="' +
      esc('Part ' + u.n + (small ? ' making smaller' : ' uploading')) +
      '" aria-valuenow="' +
      pct +
      '" aria-valuemin="0" aria-valuemax="100"><i data-meter="' +
      esc(u.id) +
      '" style="width:' +
      pct +
      '%"></i></div><div class="sp-rec-squeeze-doing"><span class="sp-rec-row-line" data-doing="' +
      esc(u.id) +
      '">' +
      esc(doing) +
      '</span>' +
      (small
        ? U.btn(
            'quiet',
            'rec-squeeze-stop',
            'send',
            'Send the Original',
            ' data-up="' + esc(u.id) + '" aria-label="' + esc('Send the Original of Part ' + u.n) + '"',
          )
        : '') +
      '</div></li>'
    );
  }

  /** Send the Original: making it smaller stops, and the file goes up as it is.*/
  function sqStop(id: string) {
    var R = S && S.rec;
    var up = R && (R.uploads || []).filter((u: RecUpload) => u.id === id)[0];
    if (up && up.squeeze && up.squeeze.ctl) up.squeeze.ctl.abort();
  }

  StudentPage.addScreens({
    file: 'rec-file-squeeze',
    click: function (act: string, el: Element) {
      if (act === 'rec-squeeze-stop' && el) sqStop(el.getAttribute('data-up') || '');
    },
    share: function (state) {
      S = state;
    },
  });

  return { classify: sqClassify, read: sqRead, take: sqTake, rowHtml: sqRowHtml, on: sqOn };
})();

window.RecFileSqueeze = RecFileSqueeze; // bridge until the classic files that read it import it
