// @ts-check
/* rec-wide-mic.js — the microphone card on a computer (artboard 51): the
   microphones the computer has (AudioRecorder.mics) and a level meter that
   moves with the sound, so a student can see the microphone works before they
   record. The one chosen is `R.deviceId`, and s/rec-flow.js records with it.

   The meter listens only when the computer has already allowed the microphone
   to this page (the permission is asked for by Record, not by looking at the
   screen); until then "Test Microphone" asks. Nothing is kept or sent: the
   stream is closed when the screen is left, and before a recording starts so
   the two never hold the device together. The bars change in place, the
   screen is not drawn again. */
export const RecWideMic = (function () {
  'use strict';
  var SEGMENTS = 20;
  var TICK = 66;
  /** @type {null | { stream: MediaStream, ctx: AudioContext, timer: number }} */
  var cur = null;
  var starting = false;

  /** The card, before the list of microphones is in; `inner` goes at its foot (the Record button). @param {string} inner */
  function html(inner) {
    var I = window.RecIcons;
    var bars = '';
    for (var i = 0; i < SEGMENTS; i++) bars += '<span></span>';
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

  /** Lights the first segments of the meter. @param {number} loud 0-1 */
  function show(loud) {
    var meter = document.querySelector('[data-meter]');
    if (!meter) return;
    var on = Math.round(Math.min(1, loud * 1.6) * SEGMENTS);
    meter.setAttribute('aria-valuenow', String(on * (100 / SEGMENTS)));
    for (var i = 0; i < meter.children.length; i++) meter.children[i].classList.toggle('on', i < on);
    var test = /** @type {HTMLElement | null} */ (document.querySelector('[data-test]'));
    if (test) test.hidden = true;
  }

  function stop() {
    if (!cur) return;
    var c = cur;
    cur = null;
    clearInterval(c.timer);
    c.stream.getTracks().forEach(t => t.stop());
    try {
      c.ctx.close();
    } catch (e) {
      /* closed already */
    }
    show(0);
    var test = /** @type {HTMLElement | null} */ (document.querySelector('[data-test]'));
    if (test) test.hidden = false;
  }

  /** Opens the chosen microphone for the meter. @param {any} R */
  function start(R) {
    var md = navigator.mediaDevices;
    if (cur || starting || !md || !md.getUserMedia) return;
    starting = true;
    var audio = R.deviceId ? { deviceId: { exact: R.deviceId } } : true;
    md.getUserMedia({ audio: audio }).then(
      function (stream) {
        starting = false;
        var w = /** @type {any} */ (window);
        var Ctx = w.AudioContext || w.webkitAudioContext;
        if (!Ctx || !window.RecWide.desk()) return stream.getTracks().forEach(t => t.stop());
        var ctx = new Ctx();
        var an = ctx.createAnalyser();
        an.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(an);
        var frame = new Uint8Array(an.fftSize);
        var timer = window.setInterval(function () {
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

  /** Puts the computer's microphones in the menu. @param {Element | null} sel @param {any} R */
  function listMics(sel, R) {
    var box = /** @type {HTMLSelectElement | null} */ (sel);
    if (!box) return;
    window.AudioRecorder.mics().then(function (list) {
      var now = /** @type {HTMLSelectElement | null} */ (document.querySelector('[data-mic]'));
      if (!now) return;
      now.replaceChildren(new Option('Default Microphone', ''), ...list.map(m => new Option(m.label, m.deviceId)));
      now.value = R.deviceId && list.some(m => m.deviceId === R.deviceId) ? R.deviceId : '';
    });
  }

  /** After the card is drawn: the menu is filled, and the meter starts if the computer has allowed the microphone. @param {Element} root @param {any} R */
  function drawn(root, R) {
    var sel = root.querySelector('[data-mic]');
    listMics(sel, R);
    if (sel) sel.addEventListener('change', onPick(R));
    if (cur) return; // the stream is still open: the new meter is lit by the next tick
    var perms = /** @type {any} */ (navigator).permissions;
    if (!perms || !perms.query) return;
    perms.query({ name: 'microphone' }).then(
      function (/** @type {any} */ st) {
        if (st.state === 'granted' && window.RecWide.desk()) start(R);
      },
      function () {},
    );
  }

  /** @param {any} R */
  function onPick(R) {
    return function (/** @type {Event} */ e) {
      R.deviceId = /** @type {HTMLSelectElement} */ (e.target).value;
      stop();
      start(R);
    };
  }

  /** @type {any} */ var S = null;
  StudentPage.addScreens({
    file: 'rec-wide-mic',
    click: function (/** @type {string} */ act) {
      var R = S && S.screen === 'rec' && S.rec;
      if (act === 'rec-wide-test' && R) start(R);
    },
    share: function (/** @type {any} */ state) {
      S = state;
    },
  });

  return { html: html, drawn: drawn, stop: stop };
})();

window.RecWideMic = RecWideMic; // bridge until the classic files that read it import it
