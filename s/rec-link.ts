// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-link.js — Add Link (docs/plans/audio-submissions-plan.md, slice A3;
   artboards 10, 27, 51 and 52), only for a piece that allows it. The field, the
   warning that a OneDrive, Google Drive or private YouTube link often opens
   only for the person who made it ("Can Your Teacher Open It?"), "or Upload the
   File Instead", and Send Link, through RecData.sendLink. Only https links
   (s/rec-link-check.js says why not, in plain words).

   `choiceHtml` is the third choice on Send Your Work (types/rec-student.d.ts).
   The screen is a step of the recording screen, `R.step === 'link'`, drawn by
   s/rec.js asking `html`; a sent link then shows the same Handed In
   screen a recording does, with Withdraw. */
import { esc } from '../shared/html.ts';

import type { StudentPageState } from './student.ts';
export const RecLink = (function () {
  'use strict';
  let S: StudentPageState | null = null;
  let kept: Record<string, string> = {}; // each piece's link as it was withdrawn
  const WORDS = {
    locked: 'This recording is already handed in. Withdraw it to hand in a link.',
    bad_link: window.RecLinkCheck.SAY.bad,
    kind_off: window.RecWords.WORDS.kind_off,
  };

  const known: Record<string, boolean> = {};
  const asked: Record<string, boolean> = {};

  /** Does this piece take a link? s/rec.js's list answers when it has been asked; otherwise the list is asked here, once, and the screen is drawn again when it answers.*/
  function allowed(aid: string) {
    const e = window.RecStudent && window.RecStudent.entry ? window.RecStudent.entry(aid) : null;
    if (e) return !!(e.settings && e.settings.takesLink);
    if (aid in known) return known[aid];
    if (!asked[aid]) {
      asked[aid] = true;
      window.RecData.list().then(
        function (rows: RecListRow[]) {
          (rows || []).forEach(r => (known[r.assessmentId] = !!(r.settings && r.settings.takesLink)));
          const R = S && S.screen === 'rec' && S.rec;
          if (R && R.step === 'home') window.RecStudent.paint('');
          else if (S && S.screen === 'send') StudentPage.paintKeepingCaret(); // a note may be being typed
        },
        function () {},
      );
    }
    return false;
  }

  /** Add Link, the third choice on Send Your Work (artboard 27). `kinds`: the teacher's ticks, where the page's
      read carries them (s/send-ways.js): the Link tick says, and the list is not waited on.
     */
  function choiceHtml(ctx: { aid: string; kinds?: { link?: boolean } }) {
    if (ctx.kinds ? !ctx.kinds.link : !allowed(ctx.aid)) return '';
    return (
      '<button type="button" class="sp-rec-choice sp-rec-choice-line" data-act="rec-link-start" data-piece="' +
      esc(ctx.aid) +
      '">' +
      window.RecUi.icon('link', 30, 2) +
      'Add Link</button>'
    );
  }

  /** Add Link, a quiet button on Your Recording's wide layouts (artboards 51, 52). */
  function openBtn() {
    return window.RecUi.btn('line', 'rec-link-open', 'link', 'Add Link');
  }

  function field(R: RecScreen) {
    return (
      '<form class="sp-rec-card sp-rec-link-card" data-form="rec-link" novalidate><label for="sp-rec-link" class="sp-rec-label">Recording Link</label>' +
      '<input id="sp-rec-link" class="sp-rec-link-input" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="' +
      esc(R.linkText || '') +
      '"' +
      (R.linkErr ? ' aria-invalid="true" aria-describedby="sp-rec-link-err"' : '') +
      '>' +
      (R.linkErr ? '<p class="sp-send-msg sp-msg" id="sp-rec-link-err" role="alert">' + esc(R.linkErr) + '</p>' : '') +
      '</form>'
    );
  }

  /** The screen.*/
  function html(R: RecScreen) {
    const U = window.RecUi;
    const I = window.RecIcons;
    if (R.step === 'linkdone') return done(R);
    return (
      U.nav({ back: 'rec-link-back', title: 'Add Link', sub: R.title }) +
      '<div class="sp-rec-body">' +
      field(R) +
      '<div class="sp-rec-warn sp-rec-link-warn">' +
      I.icon('lock', 22, 2) +
      '<div><strong>Check Link Access</strong><span>OneDrive, Google Drive and private YouTube links often open only for their owner. In Share, choose Anyone With the Link.</span></div></div>' +
      '<div class="sp-rec-or" role="presentation"><i></i><span>or</span><i></i></div>' +
      window.RecFile.pick('sp-btn sp-btn-tint sp-rec-instead', R.aid, 'note', 22, 'Upload File') +
      '</div><div class="sp-rec-foot-plain">' +
      U.btn('primary', 'rec-link-send', 'send', 'Hand In Link') +
      '</div>'
    );
  }

  /** The finished screen, for a link.*/
  function done(R: RecScreen) {
    const U = window.RecUi;
    let host = '';
    try {
      host = new URL(R.rec.link!.url).hostname;
    } catch (e) {
      /* no link to show */
    }
    return (
      '<section class="sp-send-center"><span class="sp-send-big sp-send-big-done" aria-hidden="true">' +
      U.icon('check', 40, 2.4) +
      '</span><h1 class="sp-send-title" id="sp-rec-title" tabindex="-1">Handed In</h1><p class="sp-send-piece">' +
      esc(R.title) +
      '</p>' +
      (host ? '<p class="sp-send-when">' + esc('Link · ' + host) + '</p>' : '') +
      (R.rec.canUnsend ? U.btn('line', 'rec-unsend', 'undo', 'Withdraw') : '') +
      '<button type="button" class="sp-btn sp-btn-primary sp-btn-big" data-act="rec-done">Back to Work</button></section>'
    );
  }

  /**
   * Opens the screen, from Your Recording (`from` 'home') or from Send Your Work.
   **/
  function open(R: RecScreen, from: string) {
    R.step = 'link';
    R.linkFrom = from;
    R.linkErr = '';
    R.msg = '';
    R.linkText = R.linkText || kept[R.aid] || '';
    window.RecStudent.paint('#sp-rec-link');
  }

  /** A link being withdrawn: the server keeps no copy a student can see, so Add Link starts from it while the page is
      open. */
  function keep(aid: string, link: Recording['link']) {
    if (link) kept[aid] = link.url;
  }

  /** Back: to where Add Link was opened from.*/
  function back(R: RecScreen) {
    if (R.linkFrom === 'send' && R.from === 'send' && !R.rec.parts.length) return window.RecStudent.exit();
    R.step = 'home';
    window.RecStudent.paint('#sp-rec-title');
  }

  /** Send Link.*/
  function send(R: RecScreen) {
    const r = window.RecLinkCheck.check(R.linkText || '');
    if (!r.ok) {
      R.linkErr = r.say;
      return window.RecStudent.paint('#sp-rec-link');
    }
    R.linkErr = '';
    return window.RecData.sendLink(R.aid, r.url).then(
      function (rec: Recording) {
        R.rec = rec;
        R.step = 'linkdone';
        window.RecStudent.paint('#sp-rec-title');
      },
      function (err: Error) {
        R.linkErr =
          (WORDS as Record<string, string>)[err && err.message] ||
          'The link was not handed in. Check the internet connection and try again.';
        window.RecStudent.paint('#sp-rec-link');
      },
    );
  }

  StudentPage.addScreens({
    file: 'rec-link',
    click: function (act: string, el: Element) {
      if (!S || act.indexOf('rec-link-') !== 0) return;
      if (act === 'rec-link-start') {
        const id = el.getAttribute('data-piece') || '';
        return window.RecStudent.enter(id, 'send', (R: RecScreen) => open(R, 'send'));
      }
      const R = S.screen === 'rec' && S.rec;
      if (!R) return;
      if (act === 'rec-link-open') open(R, 'home');
      else if (act === 'rec-link-back') back(R);
      else if (act === 'rec-link-send') send(R);
    },
    input: function (el: HTMLInputElement) {
      const R = S && S.screen === 'rec' && S.rec;
      if (!R || R.step !== 'link' || el.id !== 'sp-rec-link') return;
      R.linkText = el.value;
      if (!R.linkErr) return;
      R.linkErr = ''; // typing again takes the old complaint away, in place
      el.removeAttribute('aria-invalid');
      const msg = document.getElementById('sp-rec-link-err');
      if (msg) msg.remove();
    },
    submit: function (name: string) {
      const R = S && S.screen === 'rec' && S.rec;
      if (name === 'rec-link' && R) send(R);
    },
    share: function (state) {
      if (S && state !== S) kept = {}; // signed out
      S = state;
    },
  });

  return {
    choiceHtml: choiceHtml,
    openBtn: openBtn,
    html: html,
    allowed: allowed,
    keep: keep,
    check: window.RecLinkCheck.check,
  };
})();

window.RecLink = RecLink; // bridge until the classic files that read it import it
