// @ts-check
import type { RecScreen } from './rec.ts';
import type { RecUpload } from './rec-flow.ts';
/* rec-group.js — Your Recording for a group of more than two (artboard 55;
   docs/plans/audio-submissions-plan.md, slice G4s). RecHome hands the whole
   screen here when the recording has more than two people, with its own pieces
   in `h` (the foot, the sent state, the rename and upload rows) so a pair's
   screens and everything other slices add to them stay as they are.

   The header names the group; a banner says what is new since the student
   looked, with Play New; All and Mine filter a long list, which scrolls with
   the page; "N More Parts Below" says how many rows sit under the sticky foot;
   each row shows everyone who speaks in it. Who's Speaking is rec-group-who.js.
   Everything typed or sent from the server goes through esc. */
import { esc } from '../shared/html.ts';

import type { StudentPageState } from './student.ts';
/** What the Your Recording screen (s/rec-home.ts) hands the group screen to draw its own rows and ends with. */
export interface RecGroupHooks {
  open: (rec: Recording) => boolean;
  foot: (R: RecScreen) => string;
  sent: (R: RecScreen) => string;
  rename: (R: RecScreen, p: RecPart, i: number) => string;
  upload: (u: RecUpload) => string;
}

export const RecGroup = (function () {
  'use strict';
  var U = window.RecUi;
  var G = window.RecGroupModel;
  const M = U.M;
  var PEOPLE =
    '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><circle cx="17.5" cy="9" r="2.8"></circle><path d="M17 14.3a5.2 5.2 0 0 1 4.6 5.2"></path>';

  /** The people icon (the part's sheet and Who's Speaking). */
  function peopleIcon(size: number) {
    var n = size || 20;
    return (
      '<svg width="' +
      n +
      '" height="' +
      n +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      PEOPLE +
      '</svg>'
    );
  }

  /**
   * One person's circle: their colour, their initials.
   **/
  function face(rec: Recording, id: string) {
    var c = M().colour(rec.members, id, rec.me);
    return '<span class="sp-rec-face" style="background:' + c.solid + '">' + esc(G.initials(rec, id)) + '</span>';
  }

  /**
   * The circles of a part's speakers, three at most and a "+N" for the rest.
   **/
  function faces(rec: Recording, ids: string[]) {
    var shown = ids.slice(0, 3).map(id => face(rec, id));
    if (ids.length > 3) shown.push('<span class="sp-rec-face sp-rec-face-more">+' + (ids.length - 3) + '</span>');
    return (
      '<span class="sp-rec-faces" role="img" aria-label="' +
      esc('Speaking: ' + ids.map(id => G.firstName(rec, id)).join(', ')) +
      '">' +
      shown.join('') +
      '</span>'
    );
  }

  /** The group in the header: the first faces and the count (not a button: nothing opens from it).*/
  function people(rec: Recording) {
    var n = rec.members.length;
    return (
      '<span class="sp-rec-people" role="img" aria-label="' +
      esc(n + ' people in this recording') +
      '"><span class="sp-rec-faces">' +
      G.headFaces(rec, 3)
        .map((id: string) => face(rec, id))
        .join('') +
      '</span>' +
      esc(n + ' People') +
      '</span>'
    );
  }

  /** The line for the new parts, with Play New.*/
  function banner(rec: Recording) {
    var b = G.banner(rec);
    if (!b) return '';
    return (
      '<div class="sp-rec-gnew"><span class="sp-rec-gdot" aria-hidden="true"></span><span class="sp-rec-gnew-words"><b>' +
      esc(b.title) +
      '</b> ' +
      esc('from ' + b.from + ' since you looked') +
      '</span><button type="button" class="sp-rec-gplay" data-act="rec-group-new" data-play="new" data-name="the new parts" aria-label="Play the new parts">' +
      '<span class="sp-rec-play-on">' +
      U.play(12) +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', 12, 2.8) +
      '</span><span data-pwords="new" data-idle="Play New">Play New</span></button></div>'
    );
  }

  /** All and Mine, and the length of what is shown.*/
  function filterBar(R: RecScreen) {
    var rec = R.rec;
    var mode = R.gfilter === 'mine' ? 'mine' : 'all';
    var mineN = G.mine(rec).length;
    var seg = (k: string, words: string) =>
      '<button type="button" class="sp-rec-seg-b" data-act="rec-group-filter" data-filter="' +
      k +
      '" aria-pressed="' +
      (mode === k) +
      '">' +
      esc(words) +
      '</button>';
    var all = M().fmt(M().total(rec.parts)) + ' in All';
    var total =
      mode === 'all'
        ? '<button type="button" class="sp-rec-gtotal" data-act="rec-play" data-key="all" data-play="all" data-name="all the parts" aria-label="Play all the parts">' +
          '<span class="sp-rec-play-on">' +
          U.play(12) +
          '</span><span class="sp-rec-play-off">' +
          U.icon('pause', 12, 2.8) +
          '</span><span data-pwords="all" data-idle="' +
          esc(all) +
          '">' +
          esc(all) +
          '</span></button>'
        : '<span class="sp-rec-gtotal">' + esc(M().fmt(M().total(G.mine(rec))) + ' in Mine') + '</span>';
    return (
      '<div class="sp-rec-gbar"><div class="sp-rec-seg" role="group" aria-label="Show">' +
      seg('all', 'All ' + U.plural(rec.parts.length, 'Part', 'Parts')) +
      seg('mine', 'Mine · ' + mineN) +
      '</div>' +
      total +
      '</div>'
    );
  }

  /**
   * One part: play, its name and who speaks, the faces.
   **/
  function row(R: RecScreen, x: { p: RecPart; i: number }, lock: boolean) {
    var rec = R.rec;
    var p = x.p;
    var name = M().label(p, x.i + 1);
    var c = M().colour(rec.members, p.by, rec.me);
    var drag = !lock && R.gfilter !== 'mine';
    var words =
      '<span class="sp-rec-row-words"><span class="sp-rec-row-name">' +
      esc(x.i + 1 + ' · ' + name) +
      (p.isNew && p.by !== rec.me ? '<span class="sp-rec-new">New</span>' : '') +
      '</span><span class="sp-rec-row-line">' +
      esc(G.whoLine(rec, p) + ' · ' + M().fmt(M().partMs(p))) +
      '</span></span>' +
      faces(rec, G.speakersOf(p));
    return (
      '<li class="sp-rec-row sp-rec-grow' +
      (p.isNew ? ' is-new' : '') +
      (R.sheet === p.id ? ' is-acted' : '') +
      '" data-part="' +
      esc(p.id) +
      '">' +
      (drag
        ? '<button type="button" class="sp-rec-handle" data-handle="' +
          esc(p.id) +
          '" aria-label="Drag to move ' +
          esc(name) +
          '">' +
          U.HANDLE +
          '</button>'
        : '<span class="sp-rec-pad"></span>') +
      window.RecHome.playBtn('part:' + p.id, name, 'background:' + c.soft + ';color:' + c.text, 16) +
      (lock
        ? '<span class="sp-rec-open">' + words + '</span>'
        : '<button type="button" class="sp-rec-open" data-act="rec-sheet" data-part="' +
          esc(p.id) +
          '" aria-label="Open ' +
          esc(name) +
          '">' +
          words +
          '</button>') +
      '</li>'
    );
  }

  /**
   * The parts under the filter, then the ones going up.
   **/
  function list(R: RecScreen, h: RecGroupHooks, lock: boolean) {
    var shown = G.view(R.rec, R.gfilter === 'mine' ? 'mine' : 'all');
    var rows = shown.map((x: { p: RecPart; i: number }) =>
      R.renaming === x.p.id ? h.rename(R, x.p, x.i) : row(R, x, lock),
    );
    var ups = (R.uploads || []).map(h.upload);
    if (!rows.length && !ups.length) {
      return R.rec.parts.length ? '<p class="sp-rec-fine">You have not recorded a part yet.</p>' : '';
    }
    return '<ol class="sp-rec-list sp-rec-glist">' + rows.join('') + ups.join('') + '</ol>';
  }

  /**
   * The sticky foot: Record a Part in place of Play All (Play All is the total beside the filter), and Send.
   **/
  function foot(R: RecScreen, h: RecGroupHooks) {
    var html = String(h.foot(R));
    return html
      .replace(
        '<div class="sp-rec-foot">',
        '<div class="sp-rec-foot sp-rec-gfoot"><span class="sp-rec-below" data-gbelow hidden aria-hidden="true"></span>',
      )
      .replace(
        /<button[^>]*data-key="all"[\s\S]*?<\/button>/,
        U.btn('tint', 'rec-record', 'mic', 'Record a Part', ' style="min-height:50px"'),
      )
      .replace('Send Recording</button>', 'Send</button>');
  }

  /**
   * The recording while it can change.
   **/
  function openBody(R: RecScreen, h: RecGroupHooks) {
    var rec = R.rec;
    var said = G.changeWords(rec);
    if (!rec.parts.length && !(R.uploads || []).length) {
      return U.btn('primary', 'rec-record', 'mic', 'Record Here', ' style="min-height:56px"');
    }
    return (
      banner(rec) +
      filterBar(R) +
      (said ? '<p class="sp-rec-gsaid" role="status">' + esc(said) + '</p>' : '') +
      list(R, h, false) +
      (rec.window === 'closed'
        ? '<div class="sp-send-late-panel">' +
          U.icon('clock', 20, 2.2) +
          '<p class="sp-send-due">This Assignment Is Closed. Your parts are saved.</p></div>'
        : U.hook('RecFile', 'homeHtml', { aid: R.aid, title: R.title }))
    );
  }

  /**
   * The recording once sent: the A2 screen with the group's list in place of its own.
   **/
  function sentBody(R: RecScreen, h: RecGroupHooks) {
    var html = String(h.sent(R));
    return html.replace(/<ol class="sp-rec-list">[\s\S]*<\/ol>/, list(R, h, true));
  }

  /**
   * The whole screen.
   *@param h the pieces of RecHome: open, foot, sent, rename, upload
   */
  function html(R: RecScreen, h: RecGroupHooks) {
    var rec = R.rec;
    var open = h.open(rec);
    queue();
    return (
      U.nav({ back: 'rec-back', title: 'Your Recording', sub: R.title, right: people(rec) }) +
      '<div class="sp-rec-body sp-rec-gbody">' +
      (R.msg ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(R.msg) + '</p>' : '') +
      U.hook('RecFile', 'noticeHtml', R) +
      (open ? openBody(R, h) : sentBody(R, h)) +
      '</div>' +
      (open && rec.parts.length ? foot(R, h) : open ? h.foot(R) : '')
    );
  }

  /**
   * The Who's Speaking row of a part's sheet.
   **/
  function sheetAction(R: RecScreen, p: RecPart) {
    void p;
    return (
      '<button type="button" class="sp-rec-act" data-act="rec-group-who">' + peopleIcon(20) + 'Who’s Speaking</button>'
    );
  }

  function filter(R: RecScreen, el: Element) {
    R.gfilter = el.getAttribute('data-filter') === 'mine' ? 'mine' : 'all';
    window.RecStudent.paint('[data-filter="' + R.gfilter + '"]');
  }

  /** Play New: just the new parts, in order.*/
  function playNew(R: RecScreen) {
    var fresh = G.newParts(R.rec);
    window.RecPlay.toggle('new', () => ({
      segments: M().segments(fresh),
      urlOf: (p: RecPart) => R.urls[p.id],
    }));
  }

  /**
   * A press whose act starts rec-group.
   **/
  function press(S: StudentPageState, R: RecScreen, act: string, el: Element) {
    void S;
    if (act === 'rec-group-filter') return filter(R, el);
    if (act === 'rec-group-new') return playNew(R);
    return window.RecGroupWho.press(R, act, el);
  }

  /* "N More Parts Below": rows under the sticky foot, said above it. */
  var pending = false;

  function update() {
    pending = false;
    var cue = document.querySelector('[data-gbelow]');
    var foot = cue && cue.parentElement;
    if (!cue || !foot) return;
    var top = foot.getBoundingClientRect().top;
    var n = 0;
    document.querySelectorAll('.sp-rec-grow').forEach(function (r) {
      if (r.getBoundingClientRect().top >= top - 1) n += 1;
    });
    (cue as HTMLElement).hidden = !n;
    cue.textContent = n ? n + (n === 1 ? ' More Part Below' : ' More Parts Below') : '';
  }

  function queue() {
    if (pending || typeof requestAnimationFrame !== 'function') return;
    pending = true;
    requestAnimationFrame(update);
  }

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
  }

  return {
    is: G.is,
    html: html,
    press: press,
    sheetAction: sheetAction,
    peopleIcon: peopleIcon,
    face: face,
    update: update,
  };
})();

window.RecGroup = RecGroup; // bridge until the classic files that read it import it
