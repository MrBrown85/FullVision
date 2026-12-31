// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-wide-mic.ts — the microphone card on a computer (artboard 51): the
   microphones the computer has (AudioRecorder.mics) and a level meter that
   moves with the sound, so a student can see the microphone works before they
   record. The one chosen is `R.deviceId`, and s/rec-flow.ts records with it.

   The meter listens only when the computer has already allowed the microphone
   to this page (the permission is asked for by Record, not by looking at the
   screen); until then "Test Microphone" asks. Nothing is kept or sent: the
   stream is closed when the screen is left, and before a recording starts so
   the two never hold the device together. The bars change in place, the
   screen is not drawn again. */
import type { StudentPageState } from './student.ts';
export const RecWideMic = (function () {
  'use strict';
  const SEGMENTS = 20;
  const TICK = 66;
  let cur: null | { stream: MediaStream; ctx: AudioContext; timer: number } = null;
  let starting = false;

  /** The card, before the list of microphones is in; `inner` goes at its foot (the Record button).*/
  function html(inner: string) {
    const I = window.RecIcons;
    let bars = '';
    for (let i = 0; i < SEGMENTS; i++) bars += '<span></span>';
    return (
      '<div class="sp-rec-w-mic"><label for="sp-rec-mic" class="sp-rec-w-miclabel">Microphone</label>' +
      '<div class="sp-rec-select">' +
      I.icon('headset', 14, 2) +
      '<select id="sp-rec-mic" data-mic><option value="">Default Microphone</option></select>' +
      I.icon('chevronDown', 12, 2.4) +
      '</div><div class="sp-rec-meter-row"><div class="sp-rec-level-meter" data-meter role="meter" aria-label="Microphone level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
      bars +
      '</div><button type="button" class="sp-rec-test" data-act="rec-wide-test" data-test>' +
      I.icon('mic', 14, 2) +
      'Test Microphone</button></div>' +
      (inner || '') +
      '</div>'
    );
  }

  /** Lights the first segments of the meter. @param loud 0-1 */
  function show(loud: number) {
    const meter = document.querySelector('[data-meter]');
    if (!meter) return;
    const on = Math.round(Math.min(1, loud * 1.6) * SEGMENTS);
    meter.setAttribute('aria-valuenow', String(on * (100 / SEGMENTS)));
    for (let i = 0; i < meter.children.length; i++) meter.children[i].classList.toggle('on', i < on);
    const test = document.querySelector('[data-test]') as HTMLElement | null;
    if (test) test.hidden = true;
  }

  function stop() {
    if (!cur) return;
    const c = cur;
    cur = null;
    clearInterval(c.timer);
    c.stream.getTracks().forEach(t => t.stop());
    try {
      c.ctx.close();
    } catch (e) {
      /* closed already */
    }
    show(0);
    const test = document.querySelector('[data-test]') as HTMLElement | null;
    if (test) test.hidden = false;
  }

  /** Opens the chosen microphone for the meter.*/
  function start(R: RecScreen) {
    const md = navigator.mediaDevices;
    if (cur || starting || !md || !md.getUserMedia) return;
    starting = true;
    const audio = R.deviceId ? { deviceId: { exact: R.deviceId } } : true;
    md.getUserMedia({ audio: audio }).then(
      function (stream) {
        starting = false;
        const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
        const Ctx = w.AudioContext || w.webkitAudioContext;
        if (!Ctx || !window.RecWide.desk()) return stream.getTracks().forEach(t => t.stop());
        const ctx = new Ctx();
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(an);
        const frame = new Uint8Array(an.fftSize);
        const timer = window.setInterval(function () {
          an.getByteTimeDomainData(frame);
          show(window.AudioRecorder.levelOf(frame));
        }, TICK);
        cur = { stream: stream, ctx: ctx, timer: timer };
        listMics(document.querySelector('[data-mic]'), R);
      },
      function () {
        starting = false;
      },
    );
  }

  /**
   * Puts the computer's microphones in the menu.
   **/
  function listMics(sel: Element | null, R: RecScreen) {
    const box = sel as HTMLSelectElement | null;
    if (!box) return;
    window.AudioRecorder.mics().then(function (list) {
      const now = document.querySelector('[data-mic]') as HTMLSelectElement | null;
      if (!now) return;
      now.replaceChildren(new Option('Default Microphone', ''), ...list.map(m => new Option(m.label, m.deviceId)));
      now.value = R.deviceId && list.some(m => m.deviceId === R.deviceId) ? R.deviceId : '';
    });
  }

  /**
   * After the card is drawn: the menu is filled, and the meter starts if the computer has allowed the microphone.
   **/
  function drawn(root: Element, R: RecScreen) {
    const sel = root.querySelector('[data-mic]');
    listMics(sel, R);
    if (sel) sel.addEventListener('change', onPick(R));
    if (cur) return; // the stream is still open: the new meter is lit by the next tick
    const perms = navigator.permissions;
    if (!perms || !perms.query) return;
    perms.query({ name: 'microphone' }).then(
      function (st) {
        if (st.state === 'granted' && window.RecWide.desk()) start(R);
      },
      function () {},
    );
  }

  function onPick(R: RecScreen) {
    return function (e: Event) {
      R.deviceId = (e.target as HTMLSelectElement).value;
      stop();
      start(R);
    };
  }

  let S: StudentPageState | null = null;
  StudentPage.addScreens({
    file: 'rec-wide-mic',
    click: function (act: string) {
      const R = S && S.screen === 'rec' && S.rec;
      if (act === 'rec-wide-test' && R) start(R);
    },
    share: function (state) {
      S = state;
    },
  });

  return { html: html, drawn: drawn, stop: stop };
})();

window.RecWideMic = RecWideMic; // bridge until the classic files that read it import it
