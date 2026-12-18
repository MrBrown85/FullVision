// @ts-check
/* grader-audio-events.js — what a click or a key does while the grader shows a recording (A5). One set of
   listeners sits on the work section for as long as the dialog lasts (GraderAudioPlay.bind); each does
   nothing unless a recording is open. The actions are named in the markup (data-gra="…") and shared with the
   keys (teacher/grader-audio-keys.js): `act` runs one by name. */
import type { AudioSession } from './grader-audio-model.ts';
export const GraderAudioEvents = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var RM = window.RecordingModel;
  var STEP = 10000;
  var PREVIEW = 3000;
  var docBound = false;

  function act(name: string, arg?: string | number) {
    var s = G.state();
    if (!s) return;
    var P = window.GraderAudioPlay;
    var p = s.player;
    var C = window.GraderAudioComments;
    if (name === 'play') p.toggle();
    else if (name === 'back' || name === 'forward')
      jump(s, Math.max(0, Math.min(s.total, p.time() + (name === 'back' ? -STEP : STEP))));
    else if (name === 'part') goPart(s, arg as string);
    else if (name === 'part-play') bannerPlay(s, arg as string);
    else if (name === 'rate') setRate(s, arg as string | number);
    else if (name === 'skip' || name === 'boost') toggle(s, name);
    else if (name === 'version') version(s, arg as string);
    else if (name === 'changed') playChanged(s);
    else if (name === 'loop') loop(s);
    else if (name === 'loop-off') clearLoop(s);
    else if (name === 'keys') toggleKeys(s);
    else if (name === 'comment') C.begin(s);
    else if (name === 'pick') C.pick(s, arg as string);
    else if (name === 'close-picker') C.closePicker(s);
    else if (name === 'seek') seekComment(s, arg as string);
    else if (name === 'delete') C.remove(s, arg as string);
    P.paintTransport(s);
  }

  /**
   * A seek the teacher asked for: the "Resumed" chip goes.
   *
   */
  function jump(s: AudioSession, ms: number, play?: boolean) {
    s.resumed = null;
    window.GraderAudioPlay.paintResumed(s);
    // A preview still under way would take the playhead back when it ends.
    s.player.previewing = null;
    s.player.seek(ms);
    if (play) s.player.play();
  }

  /**
   * First Time or Sent Again: the pane is drawn again for the one chosen, and its player made.
   **/
  function version(s: AudioSession, v: string) {
    var pane = s.root.closest<HTMLElement>('.grader-work-scroll');
    if (!pane || !s.again || s.again.version === v) return;
    G.setVersion(s.again.base!, v);
    window.GraderAudioPlay.dispose();
    // html-safe: GraderAudio.graPaneHtml escapes every word
    pane.innerHTML = G.graPaneHtml(s.cid, s.a, s.st);
    G.mount(pane, s.cid, s.a, s.st);
    var again = pane.querySelector('[data-gra="version"][aria-pressed="true"]');
    if (again) (again as HTMLElement).focus({ preventScroll: true });
  }

  /** Play What Changed: from the first part done again or added.*/
  function playChanged(s: AudioSession) {
    var at = s.again ? s.again.states.findIndex((st: string) => st !== 'same') : -1;
    if (at >= 0) goPart(s, s.parts[at].id);
  }

  function goPart(s: AudioSession, id: string) {
    var at = RM.offsetOf(s.parts, id);
    if (at >= 0) jump(s, at, true);
  }

  /**
   *@param n part number from 1
   */
  function goPartNumber(s: AudioSession, n: number) {
    var p = s.parts[n - 1];
    if (p) goPart(s, p.id);
  }

  /**
   * Play Part 3, from the banner: it counts as seen.
   **/
  function bannerPlay(s: AudioSession, id: string) {
    G.markSeen(s.key, id);
    var banner = s.root.querySelector('.gra-banner');
    if (banner) banner.remove();
    goPart(s, id);
  }

  function setRate(s: AudioSession, rate: number | string) {
    var r = M.RATES.indexOf(Number(rate)) >= 0 ? Number(rate) : 1;
    G.setPrefs({ rate: r });
    s.player.rate(r);
    window.GraderAudioPlay.paintBar(s);
  }

  function toggle(s: AudioSession, what: 'skip' | 'boost') {
    var on = !G.prefs()[what];
    G.setPrefs({ [what]: on });
    if (what === 'skip') s.player.skipSilence(on, undefined);
    else s.player.boost(on);
    window.GraderAudioPlay.paintBar(s);
  }

  /** L: from here, to here (it loops), off.*/
  function loop(s: AudioSession) {
    s.loop = window.GraderAudioKeymap.nextLoop(s.loop, s.player.time());
    applyLoop(s);
  }
  function clearLoop(s: AudioSession) {
    s.loop = { a: null, b: null };
    applyLoop(s);
  }
  function applyLoop(s: AudioSession) {
    var on = s.loop.a != null && s.loop.b != null;
    if (on) s.player.loop(s.loop.a, s.loop.b!);
    else s.player.loop(null);
    var span = s.loop.a != null ? [s.loop.a / s.total, (s.loop.b == null ? s.loop.a : s.loop.b) / s.total] : null;
    window.AudioWave.paint(s.root, { loop: on ? span : null });
    var b = s.root.querySelector<HTMLElement>('[data-gra="loop-off"]');
    if (b) b.hidden = !on;
    if (on) s.player.seek(s.loop.a!);
  }

  function toggleKeys(s: AudioSession) {
    var work = s.root.closest('.grader-work')!;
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

  /**
   * A comment's time or pin: play from there.
   **/
  function seekComment(s: AudioSession, id: string) {
    var c = s.comments.find(x => x.id === id);
    if (c) jump(s, c.at, true);
  }

  /* ── Listeners ────────────────────────────────────────────── */

  function bind(work: Element) {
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

  function onClick(e: Event) {
    var s = G.state();
    var t = (e.target && (e.target as HTMLElement).closest ? e.target : null) as HTMLElement | null;
    if (!s || !t) return;
    var pin = t.closest('[data-pin-id]');
    if (pin) return seekComment(s, (pin as HTMLElement).dataset.pinId || '');
    var btn = t.closest('[data-gra]') as HTMLElement | null;
    if (btn) {
      var d = btn.dataset;
      act(d.gra || '', d.part || d.comment || d.crit || d.rate || d.version);
      return;
    }
    var wave = t.closest('[data-aw]');
    if (wave) jump(s, window.AudioWave.at(wave, (e as MouseEvent).clientX) * s.total);
    var keys = s.root.closest('.grader-work')!.querySelector('.gra-keys');
    if (keys && !t.closest('.gra-keys')) toggleKeys(s);
    var picker = s.root.querySelector<HTMLElement>('[data-gra-picker]');
    if (picker && !picker.hidden && !t.closest('[data-gra-picker], [data-gra="comment"]')) act('close-picker');
  }

  /** An untagged comment left with no words goes when the field is left.*/
  function onBlur(e: Event) {
    var s = G.state();
    var t = e.target as HTMLTextAreaElement;
    if (s && t && t.dataset && t.dataset.graText) window.GraderAudioComments.left(s, t.dataset.graText);
  }

  function onInput(e: Event) {
    var s = G.state();
    var t = e.target as HTMLTextAreaElement;
    if (s && t && t.dataset && t.dataset.graText) window.GraderAudioComments.typed(s, t.dataset.graText, t.value);
  }

  function onOver(e: Event) {
    var s = G.state();
    var pin = s && (e.target as HTMLElement).closest && (e.target as HTMLElement).closest<HTMLElement>('[data-pin-id]');
    if (!pin || pin === s!.hover) return;
    s!.hover = pin;
    var c = s!.comments.find(x => x.id === pin!.dataset.pinId);
    clearTimeout(s!.hoverTimer);
    if (c) s!.hoverTimer = setTimeout(() => preview(s!, c!.at), 350);
  }

  function onOut(e: Event) {
    var s = G.state();
    if (!s || !s.hover) return;
    var to = (e as MouseEvent).relatedTarget as Node | null;
    if (to && s.hover.contains && s.hover.contains(to)) return;
    s.hover = null;
    clearTimeout(s.hoverTimer);
  }

  /**
   * A short listen at a pin: a few seconds either side, then back where it was.
   **/
  function preview(s: AudioSession, at: number) {
    if (!s.hover || (s.player.playing() && s.player.previewing)) return;
    s.player.preview(Math.max(0, at - PREVIEW / 2), Math.min(s.total, at + PREVIEW));
  }

  /** The ▶ chip on a criterion card jumps to its moment.*/
  function onChipOrMark(e: Event) {
    var s = G.state();
    var t = e.target as HTMLElement;
    if (!s || !s.root.isConnected || !t || !t.closest) return;
    var chip = t.closest<HTMLElement>('.gra-moment');
    if (chip) {
      e.preventDefault();
      e.stopPropagation();
      jump(s, Number(chip.dataset.at), true);
      return;
    }
    var lv = t.closest<HTMLElement>('[data-action="graderLevel"]');
    if (lv && !t.closest('.grdt-check, .grdt-stepper'))
      window.GraderAudioComments.markLater(s, lv.dataset.critid as string, lv.dataset.level as string);
  }

  /** 1–4 on a focused criterion card marks the moment as a click on its level does.*/
  function onKeyMark(e: KeyboardEvent) {
    var s = G.state();
    var t = e.target as HTMLElement;
    if (!s || !s.root.isConnected || !t || !t.classList || !t.classList.contains('grdt-crit')) return;
    if (['1', '2', '3', '4', '5', '6'].indexOf(e.key) >= 0 && !e.metaKey && !e.ctrlKey && !e.altKey)
      window.GraderAudioComments.markLater(s, t.dataset.critid as string, e.key);
  }

  return { act: act, bind: bind, goPartNumber: goPartNumber };
})();

window.GraderAudioEvents = GraderAudioEvents; // bridge until the classic files that read it import it
