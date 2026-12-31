// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-home.js — Your Recording on the student page: the cover and status, the
   length bar, the parts in a list (the handle drags, the play button plays, the
   row opens its sheet), Keep Going, Play All and Send; the same list read-only
   once sent (artboards 41, 29, 19, 26 and 9; measurements from 16).

   Pure drawing: it takes the screen's state (`R`, from s/rec.js) and gives
   markup. Everything typed or sent from the server goes through esc. */
import { esc } from '../shared/html.ts';

import type { RecUpload } from './rec-flow.ts';
export const RecHome = (function () {
  'use strict';
  const U = window.RecUi;
  const M = U.M;

  const STATUS = {
    none: 'Saved · Not Handed In',
    draft: 'Saved · Not Handed In',
    sent: 'Handed In',
    returned: 'Returned',
    revise: 'Returned for Revision',
  };

  /** Can the parts still change?*/
  function isOpen(rec: Recording) {
    return rec.status === 'none' || rec.status === 'draft' || rec.status === 'revise';
  }

  /**
   * The play button of a part or the whole; `off`: it cannot be played yet.
   *
   */
  function playBtn(key: string, name: string, style: string, size: number, off?: boolean) {
    return (
      '<button type="button" class="sp-rec-play"' +
      (off ? ' disabled' : '') +
      ' data-act="rec-play" data-play="' +
      esc(key) +
      '" data-key="' +
      esc(key) +
      '" data-name="' +
      esc(name) +
      '" aria-label="Play ' +
      esc(name) +
      '"' +
      (style ? ' style="' + style + '"' : '') +
      '>' +
      '<span class="sp-rec-play-on">' +
      U.play(size || 18) +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', size || 18, 2.6) +
      '</span></button>'
    );
  }

  /** The cover tile, the piece, the status and where it was last recorded.*/
  function coverHtml(R: RecScreen) {
    const rec = R.rec;
    const dev =
      rec.lastDevice === 'computer'
        ? ['computer', 'Last Recorded on a Computer']
        : rec.lastDevice === 'phone'
          ? ['phone', 'Last Recorded on a Phone']
          : null;
    return (
      '<div class="sp-rec-cover"><span class="sp-rec-tile" aria-hidden="true">' +
      U.icon('mic', 30, 2) +
      '</span>' +
      '<div class="sp-rec-cover-words"><h2 class="sp-rec-piece">' +
      esc(R.title) +
      '</h2>' +
      '<span class="sp-rec-chip' +
      (rec.status === 'sent' ? ' sp-rec-chip-sent' : '') +
      '">' +
      esc(U.hook('RecTranscript', 'chip', R) || STATUS[rec.status] || STATUS.draft) +
      '</span>' +
      (dev ? '<span class="sp-rec-device">' + U.icon(dev[0], 14, 2) + esc(dev[1]) + '</span>' : '') +
      '</div></div>'
    );
  }

  /** The length bar, parts coloured by person, when the piece has a target.*/
  function lengthCard(rec: Recording) {
    if (!rec.targetMs) return '';
    const each = rec.targetPer === 'each';
    const mine = each ? rec.parts.filter((p: RecPart) => p.by === rec.me) : rec.parts;
    const used = M().total(mine);
    const segs = mine
      .map(
        (p: RecPart) =>
          '<span style="flex:' +
          Math.max(1, M().partMs(p)) +
          ';background:' +
          M().colour(rec.members, p.by, rec.me).solid +
          '"></span>',
      )
      .join('');
    const rest = Math.max(0, rec.targetMs - used);
    const pct = Math.min(100, Math.trunc((used / rec.targetMs) * 100));
    return (
      '<div class="sp-rec-card sp-rec-length"><div class="sp-rec-length-head"><span class="sp-rec-label">' +
      (each ? 'Your Length' : 'Length') +
      '</span><span class="sp-rec-num">' +
      esc(M().fmt(used) + ' of ' + M().fmt(rec.targetMs)) +
      '</span></div>' +
      '<div class="sp-rec-bar" role="progressbar" aria-label="Length so far" aria-valuenow="' +
      pct +
      '" aria-valuemin="0" aria-valuemax="100">' +
      segs +
      (rest ? '<span style="flex:' + rest + ';background:var(--surface-2)"></span>' : '') +
      '</div></div>'
    );
  }

  function rowWords(R: RecScreen, p: RecPart, i: number) {
    const rec = R.rec;
    const c = M().colour(rec.members, p.by, rec.me);
    const line =
      (p.name ? 'Part ' + (i + 1) + ' · ' : '') +
      '<span class="sp-rec-who" style="color:' +
      c.text +
      '">' +
      esc(U.who(rec, p.by)) +
      '</span> · ' +
      // A partner's part still going up: not played or sent until it is there.
      esc(p.state === 'uploading' ? 'Uploading' : M().fmt(M().partMs(p))) +
      (p.isNew ? ' · ' + esc(U.day(p.at)) : '');
    return (
      '<span class="sp-rec-row-words"><span class="sp-rec-row-name">' +
      esc(M().label(p, i + 1)) +
      (p.isNew ? '<span class="sp-rec-new">New</span>' : '') +
      '</span><span class="sp-rec-row-line">' +
      line +
      '</span></span>'
    );
  }

  /**
   * One part, the way it is shown while it is not being renamed.
   **/
  function partRow(R: RecScreen, p: RecPart, i: number) {
    const rec = R.rec;
    const name = M().label(p, i + 1);
    const c = M().colour(rec.members, p.by, rec.me);
    const style = p.isNew ? 'background:' + c.solid + ';color:#fff' : 'background:' + c.soft + ';color:' + c.text;
    const play = playBtn('part:' + p.id, name, style, 0, p.state === 'uploading');
    const lock = !isOpen(rec);
    return (
      '<li class="sp-rec-row' +
      (p.isNew ? ' is-new' : '') +
      (R.sheet === p.id ? ' is-acted' : '') +
      '" data-part="' +
      esc(p.id) +
      '">' +
      (lock
        ? '<span class="sp-rec-pad"></span>'
        : '<button type="button" class="sp-rec-handle" data-handle="' +
          esc(p.id) +
          '" aria-label="Drag to move ' +
          esc(name) +
          '">' +
          U.HANDLE +
          '</button>') +
      play +
      (lock
        ? rowWords(R, p, i)
        : '<button type="button" class="sp-rec-open" data-act="rec-sheet" data-part="' +
          esc(p.id) +
          '" aria-label="Open ' +
          esc(name) +
          '">' +
          rowWords(R, p, i) +
          U.hook('RecWide', 'wave', p) +
          U.icon('chevron', 16, 2.2) +
          '</button>') +
      '</li>'
    );
  }

  /**
   * A part's name being changed, in its row (artboard 26).
   **/
  function renameRow(R: RecScreen, p: RecPart, i: number) {
    const rec = R.rec;
    const c = M().colour(rec.members, p.by, rec.me);
    return (
      '<li class="sp-rec-row sp-rec-renaming" data-part="' +
      esc(p.id) +
      '"><form class="sp-rec-rename" data-form="rename"><div class="sp-rec-rename-top">' +
      '<span class="sp-rec-play" style="background:' +
      c.soft +
      ';color:' +
      c.text +
      '">' +
      U.play() +
      '</span><div class="sp-rec-rename-field">' +
      '<label for="sp-rec-name" class="sp-rec-rename-label">' +
      esc('Part ' + (i + 1) + ' · ' + U.who(rec, p.by) + ' · ' + M().fmt(M().partMs(p))) +
      '</label>' +
      '<input id="sp-rec-name" class="sp-rec-name" type="text" maxlength="30" autocomplete="off" value="' +
      esc(p.name || '') +
      '"></div></div>' +
      '<div class="sp-rec-rename-btns">' +
      U.btn('line', 'rec-rename-cancel', 'close', 'Cancel', ' style="min-height:44px"') +
      '<button type="submit" class="sp-btn sp-btn-primary sp-rec-btn" style="min-height:44px;font-size:16px">' +
      U.icon('check') +
      'Save Name</button></div></form></li>'
    );
  }

  /** A part going up (artboard 9).*/
  function uploadRow(u: RecUpload) {
    if (u.squeeze && !u.failed && window.RecFileSqueeze) return window.RecFileSqueeze.rowHtml(u);
    const pct = Math.trunc((u.progress || 0) * 100);
    const failed = !!u.failed;
    return (
      '<li class="sp-rec-row sp-rec-uploading" data-up="' +
      esc(u.id) +
      '"><div class="sp-rec-up-top"><span class="sp-rec-up-icon">' +
      U.icon('up', 20, 2) +
      '</span>' +
      '<span class="sp-rec-row-words"><span class="sp-rec-row-name">' +
      esc('Part ' + u.n) +
      '</span><span class="sp-rec-row-line">' +
      esc(failed ? 'Not Uploaded' : u.what || 'Uploading') +
      '</span></span>' +
      (failed ? '' : '<span class="sp-rec-pct" data-pct="' + esc(u.id) + '">' + pct + '%</span>') +
      '</div>' +
      (failed
        ? '<div class="sp-rec-rename-btns">' +
          U.btn('line', 'rec-up-drop', 'trash', 'Delete', ' data-up="' + esc(u.id) + '" style="min-height:44px"') +
          U.btn(
            'primary',
            'rec-up-retry',
            'redo',
            'Try Again',
            ' data-up="' + esc(u.id) + '" style="min-height:44px;font-size:16px"',
          ) +
          '</div>'
        : '<div class="sp-rec-meter" role="progressbar" aria-label="' +
          esc('Part ' + u.n + ' uploading') +
          '" aria-valuenow="' +
          pct +
          '" aria-valuemin="0" aria-valuemax="100"><i data-meter="' +
          esc(u.id) +
          '" style="width:' +
          pct +
          '%"></i></div>') +
      '</li>'
    );
  }

  function partList(R: RecScreen) {
    const rec = R.rec;
    const rows = rec.parts.map((p, i: number) => (R.renaming === p.id ? renameRow(R, p, i) : partRow(R, p, i)));
    const ups = (R.uploads || []).map(uploadRow);
    return rows.length + ups.length ? '<ol class="sp-rec-list">' + rows.join('') + ups.join('') + '</ol>' : '';
  }

  function footHtml(R: RecScreen) {
    const rec = R.rec;
    const total = M().total(rec.parts);
    const up = (R.uploads || []).filter(u => !u.failed)[0] || (R.uploads || [])[0];
    const closed = rec.window === 'closed';
    const late = rec.window === 'late';
    const keepGoing = rec.targetMs && total < rec.targetMs;
    const play = rec.parts.length
      ? '<button type="button" class="sp-btn sp-btn-line sp-rec-btn" data-act="rec-play" data-key="all" data-play="all" data-name="the recording" aria-label="Play the recording">' +
        '<span class="sp-rec-play-on">' +
        U.play() +
        '</span><span class="sp-rec-play-off">' +
        U.icon('pause', 18, 2.6) +
        '</span><span data-pwords="all" data-idle="' +
        esc('Play All · ' + M().fmt(total)) +
        '">' +
        esc('Play All · ' + M().fmt(total)) +
        '</span></button>'
      : '';
    const send = up
      ? '<button type="button" class="sp-btn sp-btn-primary sp-rec-btn" disabled>' +
        U.icon('send') +
        esc('Uploading Part ' + up.n + '…') +
        '</button>'
      : closed || !rec.parts.length
        ? ''
        : U.btn(keepGoing ? 'tint' : 'primary', 'rec-send', 'send', late ? 'Hand In Saved Parts' : 'Hand In Recording');
    return '<div class="sp-rec-foot">' + play + send + '</div>';
  }

  /** "Was due Fri, Dec 5", in the page's late style, while the piece is late and still open (artboard 24).*/
  function lateHtml(R: RecScreen) {
    const C = window.RecCard;
    const day = R.rec.window === 'late' && C ? C.dueOf(R.aid) : '';
    if (!day) return '';
    return (
      '<div class="sp-send-late-panel">' +
      U.icon('clock', 20, 2.2) +
      '<p class="sp-send-due">' +
      esc('Was due ' + window.RecCardModel.dayWords(day)) +
      '</p></div>'
    );
  }

  /** The recording while it can change.*/
  function bodyHtml(R: RecScreen) {
    const rec = R.rec;
    const n = rec.parts.length + (R.uploads || []).length + 1;
    const total = M().total(rec.parts);
    const keepGoing = rec.targetMs && total < rec.targetMs && rec.parts.length;
    const closed = rec.window === 'closed';
    const empty = !rec.parts.length && !(R.uploads || []).length;
    const more = closed
      ? '<div class="sp-send-late-panel">' +
        U.icon('clock', 20, 2.2) +
        '<p class="sp-send-due">This Assignment Is Closed. Your parts are saved.</p></div>'
      : empty
        ? U.btn('primary', 'rec-record', 'mic', 'Record Here', ' style="min-height:56px"')
        : keepGoing
          ? U.btn('primary', 'rec-record', 'mic', 'Continue: Record Part ' + n, ' style="min-height:56px"')
          : U.btn('tint', 'rec-record', 'mic', 'Record Another Part', ' style="min-height:50px"');
    return (
      coverHtml(R) +
      lateHtml(R) +
      lengthCard(rec) +
      (!rec.targetMs && rec.parts.length ? '<p class="sp-rec-total">' + esc(M().fmt(total) + ' in All') + '</p>' : '') +
      partList(R) +
      more +
      (closed ? '' : U.hook('RecFile', 'homeHtml', { aid: R.aid, title: R.title })) +
      U.hook('RecTranscript', 'homeHtml', R)
    );
  }

  /** The finished state: the parts as they were sent, and Withdraw while it is allowed.*/
  function sentHtml(R: RecScreen) {
    const rec = R.rec;
    const unsend = rec.canUnsend ? U.btn('line', 'rec-unsend', 'undo', 'Withdraw') : '';
    return (
      coverHtml(R) +
      lengthCard(rec) +
      partList(R) +
      '<p class="sp-rec-fine">' +
      esc(U.plural(rec.parts.length, 'Part', 'Parts') + ' · ' + M().fmt(M().total(rec.parts))) +
      '</p>' +
      '<div class="sp-rec-foot">' +
      (rec.parts.length
        ? '<button type="button" class="sp-btn sp-btn-line sp-rec-btn" data-act="rec-play" data-key="all" data-play="all" data-name="the recording" aria-label="Play the recording"><span class="sp-rec-play-on">' +
          U.play() +
          '</span><span class="sp-rec-play-off">' +
          U.icon('pause', 18, 2.6) +
          '</span><span data-pwords="all" data-idle="Play All">Play All</span></button>'
        : '') +
      unsend +
      '</div>'
    );
  }

  /** The whole screen.*/
  function screenHtml(R: RecScreen) {
    const rec = R.rec;
    if (isOpen(rec) && window.RecWide && window.RecWide.wide()) return window.RecWide.html(R);
    if (window.RecGroup && window.RecGroup.is(rec))
      return window.RecGroup.html(R, {
        open: isOpen,
        foot: footHtml,
        sent: sentHtml,
        rename: renameRow,
        upload: uploadRow,
      });
    return (
      U.nav({ back: 'rec-back', title: 'Your Recording' }) +
      '<div class="sp-rec-body">' +
      (R.msg ? '<p class="sp-send-msg sp-msg" role="alert">' + esc(R.msg) + '</p>' : '') +
      U.hook('RecFile', 'noticeHtml', R) +
      (isOpen(rec) ? bodyHtml(R) : sentHtml(R)) +
      '</div>' +
      (isOpen(rec) ? footHtml(R) : '')
    );
  }

  return { html: screenHtml, open: isOpen, playBtn: playBtn, list: partList, foot: footHtml, lengthCard: lengthCard };
})();

window.RecHome = RecHome; // bridge until the classic files that read it import it
