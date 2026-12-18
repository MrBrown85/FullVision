// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-listen.js — the screens after a take: Listen Back (artboard 12, a voice
   note with 1× and 1.5×, Keep This Part, Record It Again), and what is shown
   when the recording did not finish: Recording Stopped (artboard 7) and Your
   Microphone Is Blocked (artboard 6). Pure drawing. */
import { esc } from '../shared/html.ts';

import type { RecTake } from './rec-flow.ts';
export const RecListen = (function () {
  'use strict';
  var U = window.RecUi;
  const fmt = window.RecUi.fmt;

  /**
   * The play button, the bars and the time of a take, on the artboard's voice note.
   **/
  function bubble(take: RecTake, key: string, name: string) {
    var one = window.RecPlay.rate() === 1;
    return (
      '<div class="sp-rec-voice"><button type="button" class="sp-rec-play sp-rec-play-white" data-act="rec-play" data-play="' +
      key +
      '" data-key="' +
      key +
      '" data-name="' +
      esc(name) +
      '" aria-label="Play ' +
      esc(name) +
      '"><span class="sp-rec-play-on">' +
      U.play() +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', 18, 2.6) +
      '</span></button>' +
      '<div class="sp-rec-voice-mid"><div class="sp-rec-voice-bars" data-pbars="' +
      key +
      '" aria-hidden="true">' +
      U.bars(take.peaks && take.peaks.length ? take.peaks : [12, 18, 14, 22, 16], 36, 28) +
      '</div>' +
      '<span class="sp-rec-voice-time" data-ptime="' +
      key +
      '">' +
      esc('0:00 / ' + fmt(window.RecTrim ? window.RecTrim.lengthOf(take) : take.ms)) +
      '</span></div>' +
      '<button type="button" class="sp-rec-speed" data-act="rec-speed" aria-label="Playback speed, ' +
      (one ? '1 time' : '1.5 times') +
      '">' +
      (one ? '1×' : '1.5×') +
      '</button></div>'
    );
  }

  /** Listen Back.*/
  function listen(R: RecScreen) {
    var take = R.take || { pending: true, ms: 0 };
    var n = window.RecRecord.numberOf(R);
    return (
      U.nav({ title: 'Part ' + n, sub: R.title, center: true }) +
      '<div class="sp-rec-body sp-rec-listen"><h2 class="sp-rec-h1">Listen Back</h2>' +
      (take.pending
        ? '<p class="sp-rec-wait" role="status">Saving your recording…</p>'
        : bubble(take, 'take', 'Part ' + n) + U.hook('RecTrim', 'html', R)) +
      '</div>' +
      '<div class="sp-rec-foot-plain">' +
      U.btn('primary', 'rec-keep', 'check', 'Keep This Part', take.pending ? ' disabled' : '') +
      U.btn('line', 'rec-again', 'mic', 'Record It Again', take.pending ? ' disabled' : '') +
      '</div>'
    );
  }

  /** Recording Stopped: what was saved, and three things to do.*/
  function stopped(R: RecScreen) {
    var s = R.saved!;
    var n = window.RecRecord.numberOf(R);
    return (
      U.nav({ title: 'Part ' + n, sub: R.title, center: true }) +
      '<div class="sp-rec-body sp-rec-center"><span class="sp-rec-badge sp-rec-badge-amber">' +
      U.icon('pause', 32, 2.4) +
      '</span>' +
      '<h2 class="sp-rec-h1">' +
      esc('Recording Stopped at ' + fmt(s.ms)) +
      '</h2><p class="sp-rec-lead">' +
      esc('Saved up to ' + fmt(s.ms) + '.') +
      '</p>' +
      '<div class="sp-rec-card sp-rec-saved">' +
      '<button type="button" class="sp-rec-play" data-act="rec-play" data-play="saved" data-key="saved" data-name="what was saved" aria-label="Listen to what was saved" style="background:rgba(0,122,255,.12);color:#0058d0"><span class="sp-rec-play-on">' +
      U.play() +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', 18, 2.6) +
      '</span></button>' +
      '<div class="sp-rec-wave-small" data-pbars="saved" aria-hidden="true">' +
      U.bars(s.peaks && s.peaks.length ? s.peaks : [12, 18, 14, 22, 16], 44, 38) +
      '</div>' +
      '<span class="sp-rec-num">' +
      esc(fmt(s.ms)) +
      '</span></div></div>' +
      '<div class="sp-rec-foot-plain">' +
      U.btn('primary', 'rec-stopped-keep', 'mic', 'Keep Recording') +
      U.btn('tint', 'rec-stopped-save', 'check', 'Save It as It Is') +
      U.btn('danger', 'rec-stopped-over', 'redo', 'Start This Part Over') +
      '</div>'
    );
  }

  function stepsCard(who: string, steps: string[]) {
    return (
      '<div class="sp-rec-card"><h3 class="sp-rec-card-h">' +
      esc(who) +
      '</h3><ol class="sp-rec-steps">' +
      steps.map(t => '<li>' + esc(t) + '</li>').join('') +
      '</ol></div>'
    );
  }

  /** Your Microphone Is Blocked, and its two quieter cousins.*/
  function mic(R: RecScreen) {
    var why = R.micErr || 'blocked';
    var title =
      why === 'none'
        ? 'We Can’t Find a Microphone'
        : why === 'busy'
          ? 'Your Microphone Is Busy'
          : 'Your Microphone Is Blocked';
    var cards =
      why === 'blocked'
        ? stepsCard('On a Computer', [
            'Click the lock beside the web address.',
            'Turn on Microphone.',
            'Tap Try Again below.',
          ]) +
          stepsCard('On an iPhone or iPad', [
            'Open Settings, then Safari.',
            'Tap Microphone, then Allow.',
            'Come back and tap Try Again.',
          ])
        : stepsCard(
            why === 'none' ? 'Check This' : 'Try This',
            why === 'none'
              ? ['Plug in or turn on a microphone.', 'Tap Try Again below.']
              : ['Close any other app using the microphone.', 'Tap Try Again below.'],
          );
    return (
      U.nav({ back: 'rec-mic-back', title: 'Send Your Work', sub: R.title }) +
      '<div class="sp-rec-body"><div class="sp-rec-center"><span class="sp-rec-badge sp-rec-badge-red">' +
      U.icon('micOff', 34, 2) +
      '</span><h2 class="sp-rec-h1" style="font-size:22px">' +
      esc(title) +
      '</h2></div>' +
      cards +
      '</div>' +
      '<div class="sp-rec-foot-plain">' +
      U.btn('primary', 'rec-mic-retry', 'redo', 'Try Again') +
      U.hook('RecFile', 'insteadHtml', { aid: R.aid, title: R.title }) +
      '</div>'
    );
  }

  return { listen: listen, stopped: stopped, mic: mic };
})();

window.RecListen = RecListen; // bridge until the classic files that read it import it
