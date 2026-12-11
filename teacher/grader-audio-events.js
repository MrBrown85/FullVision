// @ts-check
/* grader-audio-events.js — what a click or a key does while the grader shows a recording (A5). One set of
   listeners sits on the work section for as long as the dialog lasts (GraderAudioPlay.bind); each does
   nothing unless a recording is open. The actions are named in the markup (data-gra="…") and shared with the
   keys (teacher/grader-audio-keys.js): `act` runs one by name. */
export const GraderAudioEvents = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var RM = window.RecordingModel;
  var STEP = 10000;
  var PREVIEW = 3000;
  var docBound = false;

  /** @param {string} name @param {any} [arg] */
  function act(name, arg) {
    var s = G.state();
    if (!s) return;
    var P = window.GraderAudioPlay;
    var p = s.player;
    var C = window.GraderAudioComments;
    if (name === 'play') p.toggle();
    else if (name === 'back' || name === 'forward')
      jump(s, Math.max(0, Math.min(s.total, p.time() + (name === 'back' ? -STEP : STEP))));
    else if (name === 'part') goPart(s, arg);
    else if (name === 'part-play') bannerPlay(s, arg);
    else if (name === 'rate') setRate(s, arg);
    else if (name === 'skip' || name === 'boost') toggle(s, name);
    else if (name === 'version') version(s, arg);
    else if (name === 'changed') playChanged(s);
    else if (name === 'loop') loop(s);
    else if (name === 'loop-off') clearLoop(s);
    else if (name === 'keys') toggleKeys(s);
    else if (name === 'comment') C.begin(s);
    else if (name === 'pick') C.pick(s, arg);
    else if (name === 'close-picker') C.closePicker(s);
    else if (name === 'seek') seekComment(s, arg);
    else if (name === 'delete') C.remove(s, arg);
    P.paintTransport(s);
  }

  /** A seek the teacher asked for: the "Resumed" chip goes. @param {any} s @param {number} ms @param {boolean} [play] */
  function jump(s, ms, play) {
    s.resumed = null;
    window.GraderAudioPlay.paintResumed(s);
    // A preview still under way would take the playhead back when it ends.
    s.player.previewing = null;
    s.player.seek(ms);
    if (play) s.player.play();
  }

  /** First Time or Sent Again: the pane is drawn again for the one chosen, and its player made. @param {any} s @param {string} v */
  function version(s, v) {
    var pane = s.root.closest('.grader-work-scroll');
    if (!pane || !s.again || s.again.version === v) return;
    G.setVersion(s.again.base, v);
    window.GraderAudioPlay.dispose();
    // html-safe: GraderAudio.graPaneHtml escapes every word
    pane.innerHTML = G.graPaneHtml(s.cid, s.a, s.st);
    G.mount(pane, s.cid, s.a, s.st);
    var again = pane.querySelector('[data-gra="version"][aria-pressed="true"]');
    if (again) /** @type {HTMLElement} */ (again).focus({ preventScroll: true });
  }

  /** Play What Changed: from the first part done again or added. @param {any} s */
  function playChanged(s) {
    var at = s.again ? s.again.states.findIndex((/** @type {string} */ st) => st !== 'same') : -1;
    if (at >= 0) goPart(s, s.parts[at].id);
  }

  /** @param {any} s @param {string} id */
  function goPart(s, id) {
    var at = RM.offsetOf(s.parts, id);
    if (at >= 0) jump(s, at, true);
  }

  /** @param {any} s @param {number} n part number from 1 */
  function goPartNumber(s, n) {
    var p = s.parts[n - 1];
    if (p) goPart(s, p.id);
  }

  /** Play Part 3, from the banner: it counts as seen. @param {any} s @param {string} id */
  function bannerPlay(s, id) {
    G.markSeen(s.key, id);
    var banner = s.root.querySelector('.gra-banner');
    if (banner) banner.remove();
    goPart(s, id);
  }

  /** @param {any} s @param {number} rate */
  function setRate(s, rate) {
    var r = M.RATES.indexOf(Number(rate)) >= 0 ? Number(rate) : 1;
    G.setPrefs({ rate: r });
    s.player.rate(r);
    window.GraderAudioPlay.paintBar(s);
  }

  /** @param {any} s @param {'skip'|'boost'} what */
  function toggle(s, what) {
    var on = !G.prefs()[what];
    G.setPrefs({ [what]: on });
    if (what === 'skip') s.player.skipSilence(on, undefined);
    else s.player.boost(on);
    window.GraderAudioPlay.paintBar(s);
  }

  /** L: from here, to here (it loops), off. @param {any} s */
  function loop(s) {
    s.loop = window.GraderAudioKeymap.nextLoop(s.loop, s.player.time());
    applyLoop(s);
  }
  /** @param {any} s */
  function clearLoop(s) {
    s.loop = { a: null, b: null };
    applyLoop(s);
  }
  /** @param {any} s */
  function applyLoop(s) {
    var on = s.loop.a != null && s.loop.b != null;
    if (on) s.player.loop(s.loop.a, s.loop.b);
    else s.player.loop(null);
    var span = s.loop.a != null ? [s.loop.a / s.total, (s.loop.b == null ? s.loop.a : s.loop.b) / s.total] : null;
    window.AudioWave.paint(s.root, { loop: on ? span : null });
    var b = s.root.querySelector('[data-gra="loop-off"]');
    if (b) b.hidden = !on;
    if (on) s.player.seek(s.loop.a);
  }

  /** @param {any} s */
  function toggleKeys(s) {
    var work = s.root.closest('.grader-work');
    var open = work.querySelector('.gra-keys');
    var btn = work.querySelector('[data-gra="keys"]');
    if (open) {
      open.remove();
      if (btn) btn.setAttribute('aria-expanded', 'false');
      return;
    }
    var box = document.createElement('div');
    box.className = 'gra-keys';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Keyboard Keys');
    // html-safe: GraderAudioHtml.graKeysHtml is fixed words
    box.innerHTML = '<h3 class="gra-keys-h">Keys</h3>' + window.GraderAudioHtml.graKeysHtml();
    work.appendChild(box);
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  /** A comment's time or pin: play from there. @param {any} s @param {string} id */
  function seekComment(s, id) {
    var c = s.comments.find((/** @type {any} */ x) => x.id === id);
    if (c) jump(s, c.at, true);
  }

  /* ── Listeners ────────────────────────────────────────────── */

  /** @param {Element} work */
  function bind(work) {
    work.addEventListener('click', onClick);
    work.addEventListener('input', onInput);
    work.addEventListener('pointerover', onOver);
    work.addEventListener('pointerout', onOut);
    work.addEventListener('focusout', onBlur);
    if (docBound) return;
    docBound = true;
    document.addEventListener('click', onChipOrMark, true);
    document.addEventListener('keydown', onKeyMark, true);
  }

  /** @param {Event} e */
  function onClick(e) {
    var s = G.state();
    var t = /** @type {HTMLElement | null} */ (e.target && /** @type {any} */ (e.target).closest ? e.target : null);
    if (!s || !t) return;
    var pin = t.closest('[data-pin-id]');
    if (pin) return seekComment(s, /** @type {HTMLElement} */ (pin).dataset.pinId || '');
    var btn = /** @type {HTMLElement | null} */ (t.closest('[data-gra]'));
    if (btn) {
      var d = btn.dataset;
      act(d.gra || '', d.part || d.comment || d.crit || d.rate || d.version);
      return;
    }
    var wave = t.closest('[data-aw]');
    if (wave) jump(s, window.AudioWave.at(wave, /** @type {MouseEvent} */ (e).clientX) * s.total);
    var keys = s.root.closest('.grader-work').querySelector('.gra-keys');
    if (keys && !t.closest('.gra-keys')) toggleKeys(s);
    var picker = s.root.querySelector('[data-gra-picker]');
    if (picker && !picker.hidden && !t.closest('[data-gra-picker], [data-gra="comment"]')) act('close-picker');
  }

  /** An untagged comment left with no words goes when the field is left. @param {Event} e */
  function onBlur(e) {
    var s = G.state();
    var t = /** @type {HTMLTextAreaElement} */ (e.target);
    if (s && t && t.dataset && t.dataset.graText) window.GraderAudioComments.left(s, t.dataset.graText);
  }

  /** @param {Event} e */
  function onInput(e) {
    var s = G.state();
    var t = /** @type {HTMLTextAreaElement} */ (e.target);
    if (s && t && t.dataset && t.dataset.graText) window.GraderAudioComments.typed(s, t.dataset.graText, t.value);
  }

  /** @param {Event} e */
  function onOver(e) {
    var s = G.state();
    var pin = s && /** @type {any} */ (e.target).closest && /** @type {any} */ (e.target).closest('[data-pin-id]');
    if (!pin || pin === s.hover) return;
    s.hover = pin;
    var c = s.comments.find((/** @type {any} */ x) => x.id === pin.dataset.pinId);
    clearTimeout(s.hoverTimer);
    if (c) s.hoverTimer = setTimeout(() => preview(s, c.at), 350);
  }

  /** @param {Event} e */
  function onOut(e) {
    var s = G.state();
    if (!s || !s.hover) return;
    var to = /** @type {any} */ (e).relatedTarget;
    if (to && s.hover.contains && s.hover.contains(to)) return;
    s.hover = null;
    clearTimeout(s.hoverTimer);
  }

  /** A short listen at a pin: a few seconds either side, then back where it was. @param {any} s @param {number} at */
  function preview(s, at) {
    if (!s.hover || (s.player.playing() && s.player.previewing)) return;
    s.player.preview(Math.max(0, at - PREVIEW / 2), Math.min(s.total, at + PREVIEW));
  }

  /** The ▶ chip on a criterion card jumps to its moment. @param {Event} e */
  function onChipOrMark(e) {
    var s = G.state();
    var t = /** @type {any} */ (e.target);
    if (!s || !s.root.isConnected || !t || !t.closest) return;
    var chip = t.closest('.gra-moment');
    if (chip) {
      e.preventDefault();
      e.stopPropagation();
      jump(s, Number(chip.dataset.at), true);
      return;
    }
    var lv = t.closest('[data-action="graderLevel"]');
    if (lv && !t.closest('.grdt-check, .grdt-stepper'))
      window.GraderAudioComments.markLater(s, lv.dataset.critid, lv.dataset.level);
  }

  /** 1–4 on a focused criterion card marks the moment as a click on its level does. @param {KeyboardEvent} e */
  function onKeyMark(e) {
    var s = G.state();
    var t = /** @type {any} */ (e.target);
    if (!s || !s.root.isConnected || !t || !t.classList || !t.classList.contains('grdt-crit')) return;
    if (['1', '2', '3', '4', '5', '6'].indexOf(e.key) >= 0 && !e.metaKey && !e.ctrlKey && !e.altKey)
      window.GraderAudioComments.markLater(s, t.dataset.critid, e.key);
  }

  return { act: act, bind: bind, goPartNumber: goPartNumber };
})();

window.GraderAudioEvents = GraderAudioEvents; // bridge until the classic files that read it import it
