// @ts-check
/* rec-file-squeeze.js — a recording made smaller on the student's device before it goes up
   (docs/plans/audio-submissions-plan.md, slice A12; the board's call 8; artboard 9's row).

   Two places use it:
   - A chosen audio or video file (s/rec-file.js asks `classify` and `read`): squeezed to Opus by
     AudioSqueeze (shared/audio-squeeze.js), so anything it can squeeze is no longer held to 100 MB.
   - A take the device recorded in something other than Opus, an older iPhone's AAC (s/rec-flow.js asks
     `take` before the upload): squeezed after Stop, before it is kept. A take already in Opus is left
     exactly as it was recorded. Nothing already stored is ever squeezed again.

   The student is never held up: if squeezing cannot be done here, fails, is cancelled, would need more memory
   than the device can safely give, or makes the file bigger, the original goes up as it does without this
   (to 100 MB, and only over that does the student get the plain sentence of s/rec-file-kind.js).

   The row (artboard 9) keeps the part's number, the file's name and the size it started at, and says under
   its bar what is happening: Making It Smaller, with a percentage and a Cancel button, then Uploading. */
window.RecFileSqueeze = (function () {
  'use strict';
  /** The types the bucket student-audio takes (supabase/functions/_shared/audio-check.ts, AUDIO_TYPES). */
  var STORED =
    'audio/webm audio/ogg audio/mp4 audio/x-m4a audio/mpeg audio/wav audio/x-wav audio/wave audio/aac audio/flac audio/x-flac'.split(
      ' ',
    );
  /** @type {any} */ var S = null;

  function sqOn() {
    return !!(window.AudioSqueeze && window.AudioSqueeze.supported());
  }

  /** What a chosen file is: as RecFileKind says, except that a file this device can squeeze is not too big yet. @param {File} file */
  function sqClassify(file) {
    var K = window.RecFileKind;
    var c = K.classify(file);
    if (c.kind !== 'big' || !sqOn()) return c;
    return K.classify({ name: file.name, type: file.type, size: 1 });
  }

  /** @param {any} up @param {string} stage @param {AbortController | null} ctl */
  function sqMark(up, stage, ctl) {
    up.squeeze = { stage: stage, ctl: ctl };
    up.progress = 0;
    window.RecStudent.paint();
  }

  /** The bar and percentage, without a repaint. @param {any} up */
  function sqMeter(up) {
    var pct = Math.trunc((up.progress || 0) * 100);
    var bar = document.querySelector('[data-meter="' + up.id + '"]');
    if (bar) /** @type {HTMLElement} */ (bar).style.width = pct + '%';
    if (bar && bar.parentElement) bar.parentElement.setAttribute('aria-valuenow', String(pct));
    var num = document.querySelector('[data-pct="' + up.id + '"]');
    if (num) num.textContent = pct + '%';
  }

  /** Squeezes `blob`; null when the original should go up instead. @param {any} up @param {Blob} blob @param {boolean} always */
  function sqRun(up, blob, always) {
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

  /**
   * A chosen file, ready to go up: squeezed when it can be, else as it is (RecFileRead.read). Rejects as
   * RecFileRead.read does, and with 'big' for a file over 100 MB that could not be squeezed.
   * @param {any} up @param {File} file @param {string} kind audio | video
   */
  function sqRead(up, file, kind) {
    var K = window.RecFileKind;
    up.what = file.name + ' · ' + K.sizeText(file.size);
    var asIs = () => {
      if (file.size > K.MAX) return Promise.reject(new Error('big'));
      return window.RecFileRead.read(file, kind);
    };
    if (!sqOn()) return asIs();
    var always = kind === 'video' || STORED.indexOf(K.mimeOf(file)) < 0;
    return sqRun(up, file, always).then(res => res || asIs());
  }

  /** A take not in Opus, squeezed before it goes up; the take keeps its length and bars. @param {any} up */
  function sqTake(up) {
    var t = up.take;
    if (!t || !t.blob || !t.key || !sqOn() || window.AudioSqueeze.isOpus(t.mime)) return Promise.resolve();
    up.what = window.RecFileKind.sizeText(t.blob.size);
    return sqRun(up, t.blob, false).then(function (res) {
      if (!res) return;
      t.blob = res.blob;
      t.mime = res.mime;
    });
  }

  /** The row of a part being made smaller, then going up (artboard 9). @param {any} u */
  function sqRowHtml(u) {
    var U = window.RecUi;
    var pct = Math.trunc((u.progress || 0) * 100);
    var small = u.squeeze.stage === 'squeeze';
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
            'close',
            'Cancel',
            ' data-up="' + esc(u.id) + '" aria-label="' + esc('Cancel Making Part ' + u.n + ' Smaller') + '"',
          )
        : '') +
      '</div></li>'
    );
  }

  /** Cancel: the original goes up instead. @param {string} id */
  function sqStop(id) {
    var R = S && S.rec;
    var up = R && (R.uploads || []).filter((/** @type {any} */ u) => u.id === id)[0];
    if (up && up.squeeze && up.squeeze.ctl) up.squeeze.ctl.abort();
  }

  StudentPage.addScreens({
    file: 'rec-file-squeeze',
    click: function (/** @type {string} */ act, /** @type {Element} */ el) {
      if (act === 'rec-squeeze-stop' && el) sqStop(el.getAttribute('data-up') || '');
    },
    share: function (/** @type {any} */ state) {
      S = state;
    },
  });

  return { classify: sqClassify, read: sqRead, take: sqTake, rowHtml: sqRowHtml, on: sqOn };
})();
