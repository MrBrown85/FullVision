// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-transcript-view.js — the screens of Create Transcript on the
   student page (docs/plans/audio-submissions-plan.md, slice A10; artboards
   35 Create Transcript, 36 Making It, 37 Your Transcript). Pure
   drawing: state in, markup out; the only things changed in place are the
   progress rows of the making screen (update) and the lit line (lit).
   Everything typed, spoken or sent from the server goes through esc. */
import { esc } from '../shared/html.ts';
import type { RecTrView, RecTrDone } from './rec-transcript.ts';
import type { RecTrSection } from './rec-transcript-model.ts';
import type { RecTrPart } from './rec-transcript-run.ts';
export const RecTranscriptView = (function () {
  'use strict';
  const U = window.RecUi;
  const X = window.RecTranscriptModel;

  const ICONS = {
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    globe:
      '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18z"></path>',
  };

  /**
   * A line icon of this file's own.
   **/
  function glyph(name: 'lock' | 'globe', size: number) {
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

  /** The button on Your Recording (artboard 35). @param have a transcript is already made this visit */
  function startButton(have: boolean) {
    return (
      '<button type="button" class="sp-btn sp-rec-btn sp-trh-btn" data-act="' +
      (have ? 'rec-tr-open' : 'rec-tr-start') +
      '">' +
      U.icon('script', 20, 2) +
      (have ? 'Your Transcript' : 'Create Transcript') +
      '</button>'
    );
  }

  /**
   * What a run says on Your Recording while the student is elsewhere.
   *@param v the run's state
   */
  function statusChip(kind: 'making' | 'ready' | 'failed', v: RecTrView | undefined | null) {
    if (kind === 'making') {
      const pct = X.percent(v!);
      return (
        '<button type="button" class="sp-trh-chip sp-trh-chip-run" data-act="rec-tr-open" data-trh-chip aria-label="Writing Out Your Transcript, ' +
        pct +
        ' percent. Open">' +
        '<span class="sp-trh-chip-row"><span class="sp-trh-spin" aria-hidden="true"></span><span>Creating Transcript…</span>' +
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
      esc((v && v.err) || 'The transcript could not be created.') +
      '</p>'
    );
  }

  /**
   * Moves the chip's percent and bar without drawing it again.
   **/
  function chipUpdate(root: ParentNode, v: RecTrView) {
    const pct = X.percent(v);
    const t = root.querySelector('[data-trh-pct]');
    if (t && t.textContent !== pct + '%') t.textContent = pct + '%';
    const bar = root.querySelector('[data-trh-bar]') as HTMLElement | null;
    if (bar) bar.style.width = pct + '%';
    const chip = root.querySelector('[data-trh-chip]');
    if (chip) chip.setAttribute('aria-label', 'Writing Out Your Transcript, ' + pct + ' percent. Open');
  }

  /** The words of the first row's right side. @param v the run's state */
  function readyNote(v: RecTrView) {
    if (v.downloading)
      return (v.loaded ? X.mb(v.loaded).replace(' MB', '') : '0') + ' of ' + X.mb(v.total!) + ' · First Time Only';
    if (v.fetched) return X.mb(v.total!) + ' · First Time Only';
    return v.warm ? 'Already on This ' + device() : 'First Time Only';
  }

  function ring(done: boolean) {
    return (
      '<span class="sp-trm-dot ' +
      (done ? 'sp-trm-done' : 'sp-trm-ring') +
      '" aria-hidden="true">' +
      U.icon('check', 16, 2.6) +
      '</span>'
    );
  }

  /**
   * Making it (artboard 36).
   * @param v the run's state
   **/
  function making(v: RecTrView, parts: RecTrPart[], title: string) {
    const ready = !!(v.warm || v.fetched) && !v.downloading;
    const w = X.writing(v, parts, title);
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

  /**
   * Puts the run's state on the making screen without drawing it again.
   **/
  function update(root: ParentNode, v: RecTrView, parts: RecTrPart[], title: string) {
    const q = (s: string) => root.querySelector(s) as HTMLElement | null;
    const ready = !!(v.warm || v.fetched) && !v.downloading;
    const w = X.writing(v, parts, title);
    const set = (s: string, t: string) => {
      const el = q(s);
      if (el && el.textContent !== t) el.textContent = t;
    };
    set('[data-trm-note]', readyNote(v));
    set('[data-trm-what]', ready ? w.what : 'Writing Out');
    set('[data-trm-of]', ready ? w.of : '');
    const bar = q('[data-trm-bar]');
    if (bar) bar.style.width = X.percent(v) + '%';
    const meter = q('[data-trm-meter]');
    if (meter) meter.setAttribute('aria-valuenow', String(X.percent(v)));
    const dot = q('[data-trm="ready"] .sp-trm-dot');
    if (dot) {
      dot.classList.toggle('sp-trm-done', ready);
      dot.classList.toggle('sp-trm-ring', !ready);
    }
  }

  /**
   * The one plain sentence, and the way back.
   **/
  function failed(sentence: string, again: boolean) {
    return (
      U.nav({ back: 'rec-tr-back', title: 'Transcript' }) +
      '<div class="sp-rec-body"><div class="sp-send-late-panel" role="alert">' +
      U.icon('clock', 20, 2.2) +
      '<p class="sp-send-due">' +
      esc(sentence) +
      '</p></div>' +
      (again ? U.btn('primary', 'rec-tr-start', 'redo', 'Try Again') : '') +
      U.btn('line', 'rec-tr-back', 'back', 'Back to Recording') +
      '</div>'
    );
  }

  /**
   * One line of the transcript, a button that plays from there.
   **/
  function lineButton(l: RecTranscript['lines'][number], i: number) {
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

  /**
   * One part's card: its name and speaker in their colour, where it starts, its lines.
   *@param s a section
   * @param count runs through the lines
   */
  function section(rec: Recording, s: RecTrSection, count: { n: number }) {
    const M = window.RecordingModel;
    const c = M.colour(rec.members, s.part.by, rec.me);
    const lines = s.lines.length
      ? s.lines.map(l => lineButton(l, count.n++)).join('')
      : '<p class="sp-trs-none">No words detected in this part.</p>';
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

  /** The language menu.*/
  function langRow(lang: string) {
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

  /**
   * Your Transcript (artboard 37).
   *@param tr the kept transcript { transcript, lang, send }
   */
  function transcript(R: RecScreen, tr: RecTrDone) {
    const count = { n: 0 };
    const chip = '<span class="sp-trs-only">' + glyph('lock', 13) + esc('This ' + device() + ' Only') + '</span>';
    return (
      U.nav({ back: 'rec-tr-back', title: 'Your Transcript', right: chip }) +
      '<div class="sp-rec-body sp-trs-body">' +
      langRow(tr.lang) +
      X.sections(R.rec, tr.transcript, window.RecordingModel)
        .map(s => section(R.rec, s, count))
        .join('') +
      '</div><div class="sp-rec-foot"><div class="sp-trs-send"><label for="sp-trs-sw">' +
      U.icon('send', 20, 2) +
      'Include With Recording</label><button type="button" id="sp-trs-sw" class="sp-trs-sw" role="switch" aria-checked="' +
      (tr.send ? 'true' : 'false') +
      '" data-act="rec-tr-send"><i></i></button></div>' +
      U.btn('primary', 'rec-tr-back', 'check', 'Done Checking') +
      '</div>'
    );
  }

  /**
   * Lights the line at index `i` (-1 for none) on the drawn screen, and scrolls it into view when it moves.
   **/
  function lit(root: ParentNode, i: number, follow: boolean) {
    root.querySelectorAll<HTMLElement>('.sp-trs-line').forEach(function (el) {
      const on = +el.dataset.i! === i;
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
