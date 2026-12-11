// @ts-check
/* rec-ui.js — the small pieces every recording screen on the student page
   draws with: line icons, the nav bar, buttons, who-and-when words
   (docs/plans/audio-submissions-plan.md, slice A2; artboards 15 and 16).
   Text reaches the page only through esc. Nothing here keeps state. */
import { esc } from '../shared/html.js';

export const RecUi = (function () {
  'use strict';

  var P = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0"></path><path d="M12 18v3"></path>',
    micOff:
      '<path d="M2 2l20 20"></path><path d="M9 9v2a3 3 0 0 0 5.1 2.1"></path><path d="M15 9.3V6a3 3 0 0 0-5.9-.6"></path><path d="M19 11a7 7 0 0 1-1.2 3.9"></path><path d="M5 11a7 7 0 0 0 11 5.7"></path><path d="M12 18v3"></path>',
    back: '<path d="M15 18l-6-6 6-6"></path>',
    chevron: '<path d="M9 18l6-6-6-6"></path>',
    pause: '<path d="M9 5v14"></path><path d="M15 5v14"></path>',
    send: '<path d="M22 2L11 13"></path><path d="M22 2l-7 20-4-9-9-4 20-7z"></path>',
    check: '<path d="M5 12l5 5L20 7"></path>',
    redo: '<path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path>',
    close: '<path d="M18 6L6 18"></path><path d="M6 6l12 12"></path>',
    rename: '<path d="M4 7V4h16v3"></path><path d="M12 4v16"></path><path d="M9 20h6"></path>',
    edit: '<path d="M17 3l4 4L8 20H4v-4L17 3z"></path>',
    up: '<path d="M12 19V5"></path><path d="M5 12l7-7 7 7"></path>',
    down: '<path d="M12 5v14"></path><path d="M19 12l-7 7-7-7"></path>',
    trash: '<path d="M3 6h18"></path><path d="M8 6V4h8v2"></path><path d="M19 6l-1 14H6L5 6"></path>',
    note: '<path d="M9 18V5l11-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="17" cy="16" r="3"></circle>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"></path><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"></path>',
    computer:
      '<rect x="2" y="4" width="20" height="13" rx="2"></rect><path d="M8 21h8"></path><path d="M12 17v4"></path>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2"></rect><path d="M11 18h2"></path>',
    script:
      '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><path d="M14 3v6h6"></path><path d="M8 13h8"></path><path d="M8 17h5"></path>',
    speakerOff: '<path d="M11 5L6 9H2v6h4l5 4V5z"></path><path d="M22 9l-6 6"></path><path d="M16 9l6 6"></path>',
    clock: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    undo: '<path d="M9 14L4 9l5-5"></path><path d="M4 9h10a6 6 0 0 1 0 12h-3"></path>',
  };
  var PLAY = '<path d="M7 4.5v15l13-7.5z"></path>';
  var HANDLE =
    '<svg width="14" height="22" viewBox="0 0 14 22" fill="currentColor" aria-hidden="true"><circle cx="4" cy="5" r="1.8"></circle><circle cx="10" cy="5" r="1.8"></circle><circle cx="4" cy="11" r="1.8"></circle><circle cx="10" cy="11" r="1.8"></circle><circle cx="4" cy="17" r="1.8"></circle><circle cx="10" cy="17" r="1.8"></circle></svg>';

  /** A line icon. @param {string} name @param {number} [size] @param {number} [stroke] */
  function icon(name, size, stroke) {
    var n = size || 18;
    return (
      '<svg width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
      (stroke || 2) +
      '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      /** @type {Record<string,string>} */ (P)[name] +
      '</svg>'
    );
  }

  /** The filled play triangle. @param {number} [size] */
  function play(size) {
    var n = size || 18;
    return (
      '<svg width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' +
      PLAY +
      '</svg>'
    );
  }

  /** A button with its icon first. @param {string} kind primary | tint | line | quiet | danger @param {string} act @param {string} ic @param {string} label @param {string} [extra] */
  function btn(kind, act, ic, label, extra) {
    var cls = {
      primary: 'sp-btn-primary',
      tint: 'sp-btn-tint',
      line: 'sp-btn-line',
      quiet: 'sp-btn-quiet',
      danger: 'sp-btn-line sp-rec-danger',
    };
    return (
      '<button type="button" class="sp-btn ' +
      /** @type {any} */ (cls)[kind] +
      ' sp-rec-btn" data-act="' +
      act +
      '"' +
      (extra || '') +
      '>' +
      icon(ic, 18, 2) +
      esc(label) +
      '</button>'
    );
  }

  /** The nav bar of the artboards: a back arrow or a Cancel, a title over the piece's name. @param {{back?:string, cancel?:string, title:string, sub?:string, center?:boolean, right?:string}} o */
  function nav(o) {
    var left = o.cancel
      ? '<button type="button" class="sp-rec-cancel" data-act="' + o.cancel + '">Cancel</button>'
      : o.back
        ? '<button type="button" class="sp-head-icon sp-rec-back" data-act="' +
          o.back +
          '" aria-label="Back">' +
          icon('back', 22, 2.2) +
          '</button>'
        : '';
    return (
      '<header class="sp-rec-nav' +
      (o.center ? (o.cancel ? ' sp-rec-nav-mid' : ' sp-rec-nav-solo') : '') +
      '">' +
      left +
      '<div class="sp-rec-nav-words"><h1 class="sp-rec-nav-title" id="sp-rec-title" tabindex="-1">' +
      esc(o.title) +
      '</h1>' +
      (o.sub ? '<span class="sp-rec-nav-sub">' + esc(o.sub) + '</span>' : '') +
      '</div>' +
      (o.right || (o.center && o.cancel ? '<span class="sp-rec-nav-gap"></span>' : '')) +
      '</header>'
    );
  }

  /** The bars of a sound level, five tall. @param {number[]} bars 0-1 each @param {string} [id] */
  function levelBars(bars, id) {
    return (
      '<span class="sp-rec-level" aria-hidden="true"' +
      (id ? ' id="' + id + '"' : '') +
      '>' +
      bars.map(b => '<i style="height:' + Math.round(6 + b * 14) + 'px"></i>').join('') +
      '</span>'
    );
  }

  /** Peaks (0-100) as `n` bars; each bar is the loudest in its slice. @param {number[]} peaks @param {number} n @param {number} height @returns {string} */
  function bars(peaks, n, height) {
    var src = peaks && peaks.length ? peaks : [30];
    var out = '';
    for (var i = 0; i < n; i++) {
      var a = Math.floor((i * src.length) / n);
      var b = Math.max(a + 1, Math.floor(((i + 1) * src.length) / n));
      var top = 0;
      for (var k = a; k < b && k < src.length; k++) top = Math.max(top, src[k]);
      out += '<i style="height:' + Math.max(4, Math.round((top / 100) * height)) + 'px"></i>';
    }
    return out;
  }

  /** "Today", "Yesterday", the weekday within the week, else "Fri, Dec 4". @param {string} iso */
  function day(iso) {
    var t = new Date(iso);
    if (isNaN(+t)) return '';
    var now = new Date();
    var d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var d1 = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    var diff = Math.round((d0 - d1) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff > 1 && diff < 7) return t.toLocaleDateString('en-CA', { weekday: 'long' });
    return t.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  /** Who made a part, in the student's words: You, Your Partner, or a first name. @param {any} rec @param {string} id */
  function who(rec, id) {
    if (id === rec.me) return 'You';
    if (rec.members.length === 2) return 'Your Partner';
    var m = rec.members.filter((/** @type {any} */ x) => x.id === id)[0];
    return m ? String(m.name).split(' ')[0] : 'Someone';
  }

  /** @param {number} n @param {string} one @param {string} many */
  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  function M() {
    return window.RecordingModel;
  }

  function X() {
    return window.RecCardModel;
  }

  /** @param {number} ms */
  function fmt(ms) {
    return window.RecordingModel.fmt(ms);
  }

  function on() {
    return !!(window.RecCard && /** @type {any} */ (window).BuildFlags.on('recordings'));
  }

  /** The markup a later slice adds at a hook point (window.RecFile, RecLink, RecEdit), or '' while it is not there. @param {string} owner @param {string} fn @param {any} ctx */
  function hook(owner, fn, ctx) {
    var o = /** @type {any} */ (window)[owner];
    return o && typeof o[fn] === 'function' ? String(o[fn](ctx) || '') : '';
  }

  return {
    hook: hook,
    icon: icon,
    play: play,
    btn: btn,
    nav: nav,
    levelBars: levelBars,
    bars: bars,
    day: day,
    who: who,
    plural: plural,
    M: M,
    X: X,
    fmt: fmt,
    on: on,
    esc: esc,
    HANDLE: HANDLE,
  };
})();

window.RecUi = RecUi; // bridge until the classic files that read it import it
