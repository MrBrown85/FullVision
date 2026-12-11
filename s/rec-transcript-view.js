// @ts-check
/* rec-transcript-view.js — the screens of Check With a Transcript on the
   student page (docs/plans/audio-submissions-plan.md, slice A10; artboards
   35 Check With a Transcript, 36 Making It, 37 Your Transcript). Pure
   drawing: state in, markup out; the only things changed in place are the
   progress rows of the making screen (update) and the lit line (lit).
   Everything typed, spoken or sent from the server goes through esc. */
import { esc } from '../shared/html.js';

export const RecTranscriptView = (function () {
  'use strict';
  let U = window.RecUi;
  let X = window.RecTranscriptModel;

  let ICONS = {
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    globe:
      '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"></path>',
  };

  /** A line icon of this file's own. @param {'lock' | 'globe'} name @param {number} size */
  function glyph(name, size) {
    return (
      '<svg width="' +
      size +
      '" height="' +
      size +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICONS[name] +
      '</svg>'
    );
  }

  /** "Phone", "iPad" or "Computer", the word the screens use for this device. */
  function device() {
    return X.deviceWord({ ua: navigator.userAgent, platform: navigator.platform, touch: navigator.maxTouchPoints });
  }

  /** The button on Your Recording (artboard 35). @param {boolean} have a transcript is already made this visit */
  function startButton(have) {
    return (
      '<button type="button" class="sp-btn sp-rec-btn sp-trh-btn" data-act="' +
      (have ? 'rec-tr-open' : 'rec-tr-start') +
      '">' +
      U.icon('script', 20, 2) +
      (have ? 'Your Transcript' : 'Check With a Transcript') +
      '</button>'
    );
  }

  /** What a run says on Your Recording while the student is elsewhere. @param {'making' | 'ready' | 'failed'} kind @param {any} v the run's state */
  function statusChip(kind, v) {
    if (kind === 'making') {
      let pct = X.percent(v);
      return (
        '<button type="button" class="sp-trh-chip sp-trh-chip-run" data-act="rec-tr-open" data-trh-chip aria-label="Writing Out Your Transcript, ' +
        pct +
        ' percent. Open">' +
        '<span class="sp-trh-chip-row"><span class="sp-trh-spin" aria-hidden="true"></span><span>Writing Out Your Transcript…</span>' +
        '<span class="sp-trh-pct" data-trh-pct>' +
        pct +
        '%</span></span><span class="sp-trh-bar" aria-hidden="true"><i data-trh-bar style="width:' +
        pct +
        '%"></i></span></button>'
      );
    }
    if (kind === 'ready') {
      return (
        '<button type="button" class="sp-trh-chip sp-trh-chip-ready" data-act="rec-tr-open" data-trh-chip>' +
        '<span class="sp-trh-chip-row">' +
        U.icon('check', 18, 2.6) +
        '<span>Transcript Ready</span>' +
        U.icon('chevron', 18, 2.2) +
        '</span></button>'
      );
    }
    return (
      '<p class="sp-trh-chip sp-trh-chip-fail" role="status">' +
      esc((v && v.err) || 'Your transcript could not be written.') +
      '</p>'
    );
  }

  /** Moves the chip's percent and bar without drawing it again. @param {ParentNode} root @param {any} v */
  function chipUpdate(root, v) {
    let pct = X.percent(v);
    let t = root.querySelector('[data-trh-pct]');
    if (t && t.textContent !== pct + '%') t.textContent = pct + '%';
    let bar = /** @type {HTMLElement | null} */ (root.querySelector('[data-trh-bar]'));
    if (bar) bar.style.width = pct + '%';
    let chip = root.querySelector('[data-trh-chip]');
    if (chip) chip.setAttribute('aria-label', 'Writing Out Your Transcript, ' + pct + ' percent. Open');
  }

  /** The words of the first row's right side. @param {any} v the run's state */
  function readyNote(v) {
    if (v.downloading)
      return (v.loaded ? X.mb(v.loaded).replace(' MB', '') : '0') + ' of ' + X.mb(v.total) + ' · First Time Only';
    if (v.fetched) return X.mb(v.total) + ' · First Time Only';
    return v.warm ? 'Already on This ' + device() : 'First Time Only';
  }

  /** @param {boolean} done */
  function ring(done) {
    return (
      '<span class="sp-trm-dot ' +
      (done ? 'sp-trm-done' : 'sp-trm-ring') +
      '" aria-hidden="true">' +
      U.icon('check', 16, 2.6) +
      '</span>'
    );
  }

  /** Making it (artboard 36). @param {any} v the run's state @param {any[]} parts @param {string} title */
  function making(v, parts, title) {
    let ready = !!(v.warm || v.fetched) && !v.downloading;
    let w = X.writing(v, parts, title);
    return (
      U.nav({
        back: 'rec-tr-back',
        title: 'Transcript',
        right: '<button type="button" class="sp-rec-cancel" data-act="rec-tr-cancel">Cancel</button>',
      }) +
      '<div class="sp-rec-body sp-trm-body"><div class="sp-rec-card sp-trm-card">' +
      '<div class="sp-trm-row" data-trm="ready">' +
      ring(ready) +
      '<span class="sp-trm-name">Getting Ready</span><span class="sp-trm-note" data-trm-note>' +
      esc(readyNote(v)) +
      '</span></div><div class="sp-trm-rule"></div>' +
      '<div class="sp-trm-row">' +
      ring(false) +
      '<span class="sp-trm-name" data-trm-what>' +
      esc(ready ? w.what : 'Writing Out') +
      '</span><span class="sp-trm-of" data-trm-of>' +
      esc(ready ? w.of : '') +
      '</span></div>' +
      '<div class="sp-rec-meter" role="progressbar" aria-label="Transcript progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
      X.percent(v) +
      '" data-trm-meter><i data-trm-bar style="width:' +
      X.percent(v) +
      '%"></i></div></div>' +
      '<p class="sp-trm-stay">' +
      glyph('lock', 18) +
      esc('Stays on This ' + device()) +
      '</p></div>'
    );
  }

  /** Puts the run's state on the making screen without drawing it again. @param {ParentNode} root @param {any} v @param {any[]} parts @param {string} title */
  function update(root, v, parts, title) {
    let q = (/** @type {string} */ s) => /** @type {HTMLElement | null} */ (root.querySelector(s));
    let ready = !!(v.warm || v.fetched) && !v.downloading;
    let w = X.writing(v, parts, title);
    let set = (/** @type {string} */ s, /** @type {string} */ t) => {
      let el = q(s);
      if (el && el.textContent !== t) el.textContent = t;
    };
    set('[data-trm-note]', readyNote(v));
    set('[data-trm-what]', ready ? w.what : 'Writing Out');
    set('[data-trm-of]', ready ? w.of : '');
    let bar = q('[data-trm-bar]');
    if (bar) bar.style.width = X.percent(v) + '%';
    let meter = q('[data-trm-meter]');
    if (meter) meter.setAttribute('aria-valuenow', String(X.percent(v)));
    let dot = q('[data-trm="ready"] .sp-trm-dot');
    if (dot) {
      dot.classList.toggle('sp-trm-done', ready);
      dot.classList.toggle('sp-trm-ring', !ready);
    }
  }

  /** The one plain sentence, and the way back. @param {string} sentence @param {boolean} again */
  function failed(sentence, again) {
    return (
      U.nav({ back: 'rec-tr-back', title: 'Transcript' }) +
      '<div class="sp-rec-body"><div class="sp-send-late-panel" role="alert">' +
      U.icon('clock', 20, 2.2) +
      '<p class="sp-send-due">' +
      esc(sentence) +
      '</p></div>' +
      (again ? U.btn('primary', 'rec-tr-start', 'redo', 'Try Again') : '') +
      U.btn('line', 'rec-tr-back', 'back', 'Back to Your Recording') +
      '</div>'
    );
  }

  /** One line of the transcript, a button that plays from there. @param {any} l @param {number} i */
  function lineButton(l, i) {
    return (
      '<button type="button" class="sp-trs-line" data-act="rec-tr-line" data-i="' +
      i +
      '" data-at="' +
      Math.round(l.at) +
      '">' +
      esc(l.text) +
      '</button>'
    );
  }

  /** One part's card: its name and speaker in their colour, where it starts, its lines. @param {any} rec @param {any} s a section @param {{ n: number }} count runs through the lines */
  function section(rec, s, count) {
    let M = window.RecordingModel;
    let c = M.colour(rec.members, s.part.by, rec.me);
    let lines = s.lines.length
      ? s.lines.map((/** @type {any} */ l) => lineButton(l, count.n++)).join('')
      : '<p class="sp-trs-none">No words were found in this part.</p>';
    return (
      '<section class="sp-rec-card sp-trs-card"><div class="sp-trs-head"><span class="sp-trs-chip" style="color:' +
      c.text +
      ';background:' +
      c.soft +
      '">' +
      esc(M.label(s.part, s.n) + ' · ' + U.who(rec, s.part.by)) +
      '</span><span class="sp-trs-time">' +
      esc(M.fmt(s.start)) +
      '</span></div>' +
      lines +
      '</section>'
    );
  }

  /** The language menu. @param {string} lang */
  function langRow(lang) {
    return (
      '<label class="sp-trs-lang" for="sp-trs-lang">' +
      glyph('globe', 18) +
      '<span>Language</span><select id="sp-trs-lang" data-trs="lang">' +
      X.LANGS.map(
        l => '<option value="' + l[0] + '"' + (l[0] === lang ? ' selected' : '') + '>' + esc(l[1]) + '</option>',
      ).join('') +
      '</select></label>'
    );
  }

  /** Your Transcript (artboard 37). @param {any} R @param {any} tr the kept transcript { transcript, lang, send } */
  function transcript(R, tr) {
    let count = { n: 0 };
    let chip = '<span class="sp-trs-only">' + glyph('lock', 13) + esc('This ' + device() + ' Only') + '</span>';
    return (
      U.nav({ back: 'rec-tr-back', title: 'Your Transcript', right: chip }) +
      '<div class="sp-rec-body sp-trs-body">' +
      langRow(tr.lang) +
      X.sections(R.rec, tr.transcript, window.RecordingModel)
        .map((/** @type {any} */ s) => section(R.rec, s, count))
        .join('') +
      '</div><div class="sp-rec-foot"><div class="sp-trs-send"><label for="sp-trs-sw">' +
      U.icon('send', 20, 2) +
      'Send With My Recording</label><button type="button" id="sp-trs-sw" class="sp-trs-sw" role="switch" aria-checked="' +
      (tr.send ? 'true' : 'false') +
      '" data-act="rec-tr-send"><i></i></button></div>' +
      U.btn('primary', 'rec-tr-back', 'check', 'Done Checking') +
      '</div>'
    );
  }

  /** Lights the line at index `i` (-1 for none) on the drawn screen, and scrolls it into view when it moves. @param {ParentNode} root @param {number} i @param {boolean} follow */
  function lit(root, i, follow) {
    root.querySelectorAll('.sp-trs-line').forEach(function (/** @type {any} */ el) {
      let on = +el.dataset.i === i;
      if (on === el.classList.contains('is-lit')) return;
      el.classList.toggle('is-lit', on);
      if (on) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
      if (on && follow && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
    });
  }

  return {
    device: device,
    startButton: startButton,
    statusChip: statusChip,
    chipUpdate: chipUpdate,
    making: making,
    update: update,
    failed: failed,
    transcript: transcript,
    lit: lit,
  };
})();

window.RecTranscriptView = RecTranscriptView; // bridge until the classic files that read it import it
