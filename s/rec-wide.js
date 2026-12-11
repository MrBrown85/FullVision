// @ts-check
/* rec-wide.js — Your Recording on a tablet and a computer (artboards 52 and 51;
   docs/plans/audio-submissions-plan.md, slice A3). From 640 px wide, s/rec-home.js
   asks `wide()` and `html(R)` draws the screen here instead of the phone's:

   - A tablet (640 to 1023 px, an iPad at 744, 820 or 1024 held upright): one
     wider column. The length, the parts with a small waveform each, two large
     buttons (Record Part 3, Choose From Files), "Recorded It in Voice
     Memos?" with its three steps, Paste a Link Instead, and Play All and
     Send Recording pinned at the bottom.
   - A computer (1024 px and up): two panes. Left, the parts, Play All and
     Send Recording. Right, "Add a Part": a place to drop an audio file (a
     file dropped anywhere on the page goes there), Choose an Audio File, the
     microphone to use with a level meter, Record Part 3 with Space as its key,
     and Paste a Link Instead.

   Everything drawn here is the phone's own pieces (RecHome.list, foot,
   lengthCard) laid out again by s/rec-wide.css, so a press means the same
   thing on every size. The microphone list and the meter are s/rec-wide-mic.js. */
import { esc } from '../shared/html.js';

export const RecWide = (function () {
  'use strict';
  /** @type {any} */ var S = null;
  var TABLET = '(min-width: 640px)';
  var DESKTOP = '(min-width: 1024px)';
  var VM_KEY = 'fv-rec-voice-memos-closed';
  var STATUS = { none: 'Saved · Not Sent Yet', draft: 'Saved · Not Sent Yet', revise: 'Returned for Revision' };

  /** @param {string} q */
  function matches(q) {
    return typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
  }

  function wide() {
    return matches(TABLET);
  }

  function desk() {
    return matches(DESKTOP);
  }

  /** A part's small waveform, in its row (s/rec-home.js asks; the phone's CSS hides it). @param {any} p */
  function wave(p) {
    return (
      '<span class="sp-rec-wave-small sp-rec-mini-wave" data-pbars="part:' +
      esc(p.id) +
      '" aria-hidden="true">' +
      window.RecUi.bars(p.peaks, 40, 28) +
      '</span>'
    );
  }

  /** The status chip, with how much of the length is used when there is one. @param {any} rec */
  function chip(rec) {
    var M = window.RecordingModel;
    var text = /** @type {any} */ (STATUS)[rec.status] || STATUS.draft;
    if (rec.targetMs) {
      var used = rec.targetPer === 'each' ? rec.parts.filter((/** @type {any} */ p) => p.by === rec.me) : rec.parts;
      text += ' · ' + M.fmt(M.total(used)) + ' of ' + Math.round(rec.targetMs / 60000) + ' Min';
    }
    return '<span class="sp-rec-chip">' + esc(text) + '</span>';
  }

  /** @param {any} R */
  function vmClosed(R) {
    if (R.vmClosed != null) return R.vmClosed;
    try {
      R.vmClosed = localStorage.getItem(VM_KEY) === '1';
    } catch (e) {
      R.vmClosed = false;
    }
    return R.vmClosed;
  }

  /** "Recorded It in Voice Memos?" and its three steps (artboard 52). */
  function voiceMemos() {
    var I = window.RecIcons;
    return (
      '<section class="sp-rec-vm" aria-labelledby="sp-rec-vm-h"><div class="sp-rec-vm-head"><span class="sp-rec-vm-tile">' +
      I.icon('wave', 20, 2.2) +
      '</span><h2 id="sp-rec-vm-h" class="sp-rec-vm-title">Recorded It in Voice Memos?</h2>' +
      '<button type="button" class="sp-rec-vm-x" data-act="rec-wide-vm-close" aria-label="Close">' +
      I.icon('close', 14, 2.4) +
      '</button></div><ol class="sp-rec-vm-steps"><li>In Voice Memos, tap the recording, then tap ⋯.</li>' +
      '<li>Tap Save to Files, then Save.</li><li>Come back and tap Choose From Files.</li></ol></section>'
    );
  }

  /** Paste a Link Instead, when the piece allows a link. @param {any} R */
  function linkBtn(R) {
    return window.RecLink && window.RecLink.allowed(R.aid) ? window.RecLink.openBtn() : '';
  }

  /** The tablet's add buttons, and what goes with them. @param {any} R */
  function tablet(R) {
    var n = window.RecRecord.numberOf(R);
    var I = window.RecIcons;
    return (
      '<div class="sp-rec-w-two"><button type="button" class="sp-rec-w-big sp-rec-w-big-primary" data-act="rec-record"><span class="sp-rec-w-disc">' +
      I.icon('mic', 28, 2) +
      '</span>' +
      esc('Record Part ' + n) +
      '</button>' +
      window.RecFile.pick('sp-rec-w-big sp-rec-w-big-tint', R.aid, 'note', 26, 'Choose From Files') +
      '</div>' +
      (vmClosed(R) ? '' : voiceMemos()) +
      linkBtn(R)
    );
  }

  /** The computer's right pane: the drop place, the microphone, Record, the link. @param {any} R */
  function computer(R) {
    var I = window.RecIcons;
    var n = window.RecRecord.numberOf(R);
    return (
      '<h2 class="sp-rec-w-h">Add a Part</h2>' +
      '<div class="sp-rec-drop" data-drop><span class="sp-rec-drop-ic">' +
      I.icon('note', 32, 1.8) +
      '</span><span class="sp-rec-drop-words">Drop an Audio File Here</span>' +
      window.RecFile.pick('sp-btn sp-btn-tint sp-rec-drop-btn', R.aid, 'file', 16, 'Choose an Audio File') +
      '</div>' +
      window.RecWideMic.html(
        '<button type="button" class="sp-btn sp-btn-primary sp-rec-w-record" data-act="rec-record">' +
          I.icon('mic', 16, 2) +
          esc('Record Part ' + n) +
          '<kbd class="sp-rec-key">Space</kbd></button>',
      ) +
      linkBtn(R)
    );
  }

  /** The whole screen, for an open recording. @param {any} R */
  function html(R) {
    var U = window.RecUi;
    var H = window.RecHome;
    var rec = R.rec;
    var isDesk = desk();
    var closed = rec.window === 'closed';
    var add = closed
      ? '<div class="sp-send-late-panel">' +
        U.icon('clock', 20, 2.2) +
        '<p class="sp-send-due">This Assignment Is Closed. Your parts are saved.</p></div>'
      : isDesk
        ? computer(R)
        : tablet(R);
    return (
      U.nav({ back: 'rec-back', title: 'Your Recording', sub: R.title, right: isDesk ? '' : chip(rec) }) +
      '<div class="sp-rec-wide ' +
      (isDesk ? 'is-desk' : 'is-tab') +
      '" data-wide>' +
      (R.msg ? '<p class="sp-send-msg sp-msg sp-rec-w-msg" role="alert">' + esc(R.msg) + '</p>' : '') +
      U.hook('RecFile', 'noticeHtml', R) +
      '<section class="sp-rec-w-parts">' +
      (isDesk ? '<div class="sp-rec-w-top"><h2 class="sp-rec-w-h">Your Recording</h2>' + chip(rec) + '</div>' : '') +
      (isDesk ? '' : H.lengthCard(rec)) +
      H.list(R) +
      '</section><section class="sp-rec-w-add">' +
      add +
      '</section><div class="sp-rec-w-foot">' +
      H.foot(R) +
      '</div></div>'
    );
  }

  /** @returns {any} the recording on its own screen, drawn wide and open, or null */
  function here() {
    var R = S && S.screen === 'rec' && S.rec;
    return R && R.step === 'home' && R.rec && window.RecHome.open(R.rec) && wide() ? R : null;
  }

  function repaint() {
    if (here()) window.RecStudent.paint('');
  }

  /** @param {DragEvent} e */
  function hasFiles(e) {
    return !!(e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0);
  }

  /** @param {boolean} on */
  function over(on) {
    var box = document.querySelector('[data-wide]');
    if (box) box.classList.toggle('is-over', on);
  }

  /** A file dragged over the page, dropped or taken away. */
  function wireDrop() {
    document.addEventListener('dragenter', function (e) {
      if (here() && hasFiles(e)) over(true);
    });
    document.addEventListener('dragover', function (e) {
      if (!here() || !hasFiles(e)) return;
      e.preventDefault();
      over(true);
    });
    document.addEventListener('dragleave', function (e) {
      if (!e.relatedTarget) over(false);
    });
    document.addEventListener('drop', function (e) {
      var R = here();
      if (!R || !hasFiles(e)) return;
      e.preventDefault();
      over(false);
      var list = Array.prototype.slice.call(/** @type {DataTransfer} */ (e.dataTransfer).files || []);
      if (R.rec.window === 'closed') return;
      list.forEach(f => window.RecFile.take(R, f));
    });
  }

  /** Space starts a recording on a computer, when nothing else has the keyboard. */
  function wireSpace() {
    document.addEventListener('keydown', function (e) {
      var R = here();
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !R || !desk()) return;
      var t = /** @type {Element | null} */ (e.target);
      if (t && t.closest && t.closest('input, textarea, select, button, a, label, [contenteditable], [role="slider"]'))
        return;
      if (R.rec.window === 'closed' || R.sheet || R.renaming || !window.RecStudent.on()) return;
      e.preventDefault();
      window.RecWideMic.stop();
      window.RecFlow.begin(S, R, false);
    });
  }

  if (typeof window.matchMedia === 'function') {
    [TABLET, DESKTOP].forEach(function (q) {
      var mq = window.matchMedia(q);
      if (mq && typeof mq.addEventListener === 'function') mq.addEventListener('change', repaint);
    });
  }
  wireDrop();
  wireSpace();

  StudentPage.addScreens({
    file: 'rec-wide',
    click: function (/** @type {string} */ act) {
      var R = S && S.screen === 'rec' && S.rec;
      if (!R) return;
      if (act === 'rec-record') window.RecWideMic.stop();
      if (act !== 'rec-wide-vm-close') return;
      R.vmClosed = true;
      try {
        localStorage.setItem(VM_KEY, '1');
      } catch (e) {
        /* kept for this visit only */
      }
      window.RecStudent.paint('#sp-rec-title');
    },
    drawn: function (/** @type {Element} */ root) {
      var R = here();
      if (R && desk()) window.RecWideMic.drawn(root, R);
      else window.RecWideMic.stop();
    },
    share: function (/** @type {any} */ state) {
      if (S && state !== S) window.RecWideMic.stop();
      S = state;
    },
  });

  return { wide: wide, desk: desk, html: html, wave: wave };
})();

window.RecWide = RecWide; // bridge until the classic files that read it import it
