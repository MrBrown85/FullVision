// @ts-check
/* rec-link.js — Paste a Link (docs/plans/audio-submissions-plan.md, slice A3;
   artboards 10, 27, 51 and 52), only for a piece that allows it. The field, the
   warning that a OneDrive, Google Drive or private YouTube link often opens
   only for the person who made it ("Can Your Teacher Open It?"), "or Upload the
   File Instead", and Send Link, through RecData.sendLink. Only https links
   (s/rec-link-check.js says why not, in plain words).

   `choiceHtml` is the third choice on Send Your Work (types/rec-student.d.ts).
   The screen is a step of the recording screen, `R.step === 'link'`, drawn by
   s/rec.js asking `html`; a sent link then shows the same Sent to Your Teacher
   screen a recording does, with Unsend. */
import { esc } from '../shared/html.js';

export const RecLink = (function () {
  'use strict';
  /** @type {any} */ var S = null;
  var WORDS = {
    locked: 'This recording has already been sent. Unsend it to send a link.',
    bad_link: window.RecLinkCheck.SAY.bad,
    kind_off: window.RecWords.WORDS.kind_off,
  };

  /** @type {Record<string, boolean>} */
  var known = {};
  /** @type {Record<string, boolean>} */
  var asked = {};

  /** Does this piece take a link? s/rec.js's list answers when it has been asked; otherwise the list is asked here, once, and the screen is drawn again when it answers. @param {string} aid */
  function allowed(aid) {
    var e = window.RecStudent && window.RecStudent.entry ? window.RecStudent.entry(aid) : null;
    if (e) return !!(e.settings && e.settings.takesLink);
    if (aid in known) return known[aid];
    if (!asked[aid]) {
      asked[aid] = true;
      window.RecData.list().then(
        function (/** @type {any[]} */ rows) {
          (rows || []).forEach(r => (known[r.assessmentId] = !!(r.settings && r.settings.takesLink)));
          var R = S && S.screen === 'rec' && S.rec;
          if ((R && R.step === 'home') || (S && S.screen === 'send')) window.RecStudent.paint('');
        },
        function () {},
      );
    }
    return false;
  }

  /** Paste a Link, the third choice on Send Your Work (artboard 27). `kinds`: the teacher's ticks, where the page's
      read carries them (s/send-ways.js): the Link tick says, and the list is not waited on.
      @param {{ aid: string, kinds?: any }} ctx */
  function choiceHtml(ctx) {
    if (ctx.kinds ? !ctx.kinds.link : !allowed(ctx.aid)) return '';
    return (
      '<button type="button" class="sp-rec-choice sp-rec-choice-line" data-act="rec-link-start" data-piece="' +
      esc(ctx.aid) +
      '">' +
      window.RecUi.icon('link', 30, 2) +
      'Paste a Link</button>'
    );
  }

  /** Paste a Link Instead, a quiet button on Your Recording's wide layouts (artboards 51, 52). */
  function openBtn() {
    return window.RecUi.btn('line', 'rec-link-open', 'link', 'Paste a Link Instead');
  }

  /** @param {any} R */
  function field(R) {
    return (
      '<form class="sp-rec-card sp-rec-link-card" data-form="rec-link" novalidate><label for="sp-rec-link" class="sp-rec-label">Link to Your Recording</label>' +
      '<input id="sp-rec-link" class="sp-rec-link-input" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="' +
      esc(R.linkText || '') +
      '"' +
      (R.linkErr ? ' aria-invalid="true" aria-describedby="sp-rec-link-err"' : '') +
      '>' +
      (R.linkErr ? '<p class="sp-send-msg sp-msg" id="sp-rec-link-err" role="alert">' + esc(R.linkErr) + '</p>' : '') +
      '</form>'
    );
  }

  /** The screen. @param {any} R */
  function html(R) {
    var U = window.RecUi;
    var I = window.RecIcons;
    if (R.step === 'linkdone') return done(R);
    return (
      U.nav({ back: 'rec-link-back', title: 'Paste a Link', sub: R.title }) +
      '<div class="sp-rec-body">' +
      field(R) +
      '<div class="sp-rec-warn sp-rec-link-warn">' +
      I.icon('lock', 22, 2) +
      '<div><strong>Can Your Teacher Open It?</strong><span>OneDrive, Google Drive and private YouTube links often open only for you. In Share, choose Anyone With the Link.</span></div></div>' +
      '<div class="sp-rec-or" role="presentation"><i></i><span>or</span><i></i></div>' +
      window.RecFile.pick('sp-btn sp-btn-tint sp-rec-instead', R.aid, 'note', 22, 'Upload the File Instead') +
      '</div><div class="sp-rec-foot-plain">' +
      U.btn('primary', 'rec-link-send', 'send', 'Send Link') +
      '</div>'
    );
  }

  /** The finished screen, for a link. @param {any} R */
  function done(R) {
    var U = window.RecUi;
    var host = '';
    try {
      host = new URL(R.rec.link.url).hostname;
    } catch (e) {
      /* no link to show */
    }
    return (
      '<section class="sp-send-center"><span class="sp-send-big sp-send-big-done" aria-hidden="true">' +
      U.icon('check', 40, 2.4) +
      '</span><h1 class="sp-send-title" id="sp-rec-title" tabindex="-1">Sent to Your Teacher</h1><p class="sp-send-piece">' +
      esc(R.title) +
      '</p>' +
      (host ? '<p class="sp-send-when">' + esc('Link · ' + host) + '</p>' : '') +
      (R.rec.canUnsend ? U.btn('line', 'rec-unsend', 'undo', 'Unsend') : '') +
      '<button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="rec-done">Back to My Work</button></section>'
    );
  }

  /** Opens the screen, from Your Recording (`from` 'home') or from Send Your Work. @param {any} R @param {string} from */
  function open(R, from) {
    R.step = 'link';
    R.linkFrom = from;
    R.linkErr = '';
    R.msg = '';
    window.RecStudent.paint('#sp-rec-link');
  }

  /** Back: to where Paste a Link was opened from. @param {any} R */
  function back(R) {
    if (R.linkFrom === 'send' && R.from === 'send' && !R.rec.parts.length) return window.RecStudent.exit();
    R.step = 'home';
    window.RecStudent.paint('#sp-rec-title');
  }

  /** Send Link. @param {any} R */
  function send(R) {
    var r = window.RecLinkCheck.check(R.linkText || '');
    if (!r.ok) {
      R.linkErr = r.say;
      return window.RecStudent.paint('#sp-rec-link');
    }
    R.linkErr = '';
    return window.RecData.sendLink(R.aid, r.url).then(
      function (/** @type {any} */ rec) {
        R.rec = rec;
        R.step = 'linkdone';
        window.RecStudent.paint('#sp-rec-title');
      },
      function (/** @type {any} */ err) {
        R.linkErr =
          /** @type {any} */ (WORDS)[err && err.message] || 'That did not send. Check your connection and try again.';
        window.RecStudent.paint('#sp-rec-link');
      },
    );
  }

  StudentPage.addScreens({
    file: 'rec-link',
    click: function (/** @type {string} */ act, /** @type {Element} */ el) {
      if (!S || act.indexOf('rec-link-') !== 0) return;
      if (act === 'rec-link-start') {
        var id = el.getAttribute('data-piece') || '';
        return window.RecStudent.enter(id, 'send', (/** @type {any} */ R) => open(R, 'send'));
      }
      var R = S.screen === 'rec' && S.rec;
      if (!R) return;
      if (act === 'rec-link-open') open(R, 'home');
      else if (act === 'rec-link-back') back(R);
      else if (act === 'rec-link-send') send(R);
    },
    input: function (/** @type {any} */ el) {
      var R = S && S.screen === 'rec' && S.rec;
      if (!R || R.step !== 'link' || el.id !== 'sp-rec-link') return;
      R.linkText = el.value;
      if (!R.linkErr) return;
      R.linkErr = ''; // typing again takes the old complaint away, in place
      el.removeAttribute('aria-invalid');
      var msg = document.getElementById('sp-rec-link-err');
      if (msg) msg.remove();
    },
    submit: function (/** @type {string} */ name) {
      var R = S && S.screen === 'rec' && S.rec;
      if (name === 'rec-link' && R) send(R);
    },
    share: function (/** @type {any} */ state) {
      S = state;
    },
  });

  return { choiceHtml: choiceHtml, openBtn: openBtn, html: html, allowed: allowed, check: window.RecLinkCheck.check };
})();

window.RecLink = RecLink; // bridge until the classic files that read it import it
