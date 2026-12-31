// @ts-check
/* rec-card-view.js — what a card on Assignments says under its title when the piece takes a recording
   (docs/plans/audio-submissions-plan.md, slice A4; artboards 18, 20, 23, 24, 25 and the revision card of 22).
   Pure drawing: `c` is { p, rec, now, zone, msg }. Everything from the data goes through esc; the
   dates are RecCardModel's, in the class's zone. */
import { esc } from '../shared/html.ts';

/** What a card is drawn from: the piece, its recording, the time now, the class's zone and the last press's message. */
export interface RecCardInput {
  p: SvPiece;
  rec: Recording;
  now: number;
  zone: string;
  msg: string;
}

export const RecCardView = (function () {
  'use strict';
  const U = window.RecUi;
  const M = U.M;
  const X = U.X;

  /** "2 Parts · 4:52".*/
  function length(rec: Recording) {
    return U.plural(rec.parts.length, 'Part', 'Parts') + ' · ' + M().fmt(M().total(rec.parts));
  }

  /** The length bar of the parts, one colour per person (artboard 23).*/
  function bar(rec: Recording) {
    return (
      '<div class="sp-rc-bar" aria-hidden="true">' +
      rec.parts
        .map(
          (p: RecPart) =>
            '<span style="flex:' +
            Math.max(1, M().partMs(p)) +
            ';background:' +
            M().colour(rec.members, p.by, rec.me).solid +
            '"></span>',
        )
        .join('') +
      '</div>'
    );
  }

  /** The newest part's time, "Last recorded Wed, 7:40 p.m.".*/
  function lastLine(c: RecCardInput) {
    const at = c.rec.parts.reduce((m: string, p: RecPart) => (p.at > m ? p.at : m), '');
    return at
      ? 'Last recorded ' +
          X()
            .whenWords(at, c.now, c.zone)
            .replace(/^(Today|Yesterday)/, w => w.toLowerCase())
      : '';
  }

  /**
   * A button that acts on this piece.
   **/
  function btn(kind: string, act: string, icon: string, label: string, c: RecCardInput) {
    const html = U.btn(kind, act, icon === 'play' ? 'mic' : icon, label, ' data-piece="' + esc(c.p.id) + '"');
    // The play triangle is filled, not a line icon: RecUi draws it apart from the line icons.
    return icon === 'play' ? html.replace(/<svg[\s\S]*?<\/svg>/, U.play(18)) : html;
  }

  /** A line that says something went wrong with the last press.*/
  function said(c: RecCardInput) {
    return c.msg ? '<p class="sp-msg sp-rc-said" role="alert">' + esc(c.msg) + '</p>' : '';
  }

  /**
   * "Your partner", or a first name in a bigger group.
   *
   */
  function whoWords(rec: Recording, id: string, lower?: boolean) {
    const w = id === rec.me ? 'You' : rec.members.length === 2 ? 'Your Partner' : U.who(rec, id);
    return lower ? w.charAt(0) + w.slice(1).toLowerCase() : w;
  }

  /** Started, not sent (artboard 23).*/
  function unfinished(c: RecCardInput) {
    return (
      '<div class="sp-rc-box"><div class="sp-rc-row"><span class="sp-rc-lead">Started · Not Handed In</span><span class="sp-rc-num">' +
      esc(length(c.rec)) +
      '</span></div>' +
      bar(c.rec) +
      '<span class="sp-rc-note">' +
      esc(lastLine(c)) +
      '</span></div>' +
      btn('primary', 'rc-open', 'mic', 'Continue Recording', c)
    );
  }

  /** A partner added a part (artboard 18).*/
  function partner(c: RecCardInput) {
    const rec = c.rec;
    const fresh = rec.parts.filter((p: RecPart) => p.isNew && p.by !== rec.me);
    const last = fresh[fresh.length - 1] || rec.parts[rec.parts.length - 1];
    const who = whoWords(rec, last.by, true);
    const head =
      fresh.length > 1
        ? who + ' added ' + fresh.length + ' Parts'
        : who + ' added ' + M().label(last, rec.parts.indexOf(last) + 1);
    return (
      '<div class="sp-rc-news"><span class="sp-rc-dot">' +
      U.icon('mic', 18, 2) +
      '</span><div class="sp-rc-news-words"><span class="sp-rc-news-h">' +
      esc(head) +
      '</span><span class="sp-rc-news-s">' +
      esc(X().whenWords(last.at, c.now, c.zone) + ' · ' + M().fmt(M().partMs(last))) +
      '</span></div></div><div class="sp-rc-row"><span class="sp-rc-chip">Not Handed In</span><span class="sp-rc-num">' +
      esc(length(rec)) +
      '</span></div>' +
      btn('primary', 'rc-open', 'play', 'View Recording', c)
    );
  }

  /**
   * The play button of a part or of all.
   **/
  function playBtn(key: string, name: string, size: number) {
    return window.RecHome.playBtn(key, name, '', size).replace('data-act="rec-play"', 'data-act="rc-play"');
  }

  /**
   * One part, in the list of what was sent.
   **/
  function partRow(rec: Recording, p: RecPart, i: number) {
    const name = M().label(p, i + 1);
    return (
      '<li class="sp-rc-part">' +
      playBtn('part:' + p.id, name, 14) +
      '<span class="sp-rc-part-name">' +
      esc(name) +
      '</span><span class="sp-rc-part-line">' +
      esc(whoWords(rec, p.by) + ' · ' + M().fmt(M().partMs(p))) +
      '</span></li>'
    );
  }

  /** Sent, waiting to be graded (artboard 20).*/
  function sent(c: RecCardInput) {
    const rec = c.rec;
    const by =
      rec.sentBy === rec.me ? 'Handed in by you' : 'Handed in by ' + whoWords(rec, rec.sentBy!, true).toLowerCase();
    const when = rec.sentAt ? X().whenWords(rec.sentAt, c.now, c.zone) + ' · ' : '';
    return (
      '<button type="button" class="sp-rc-news sp-rc-news-ok" data-act="rc-open" data-piece="' +
      esc(c.p.id) +
      '"><span class="sp-rc-dot">' +
      U.icon('check', 18, 2.4) +
      '</span><span class="sp-rc-news-words"><span class="sp-rc-news-h">' +
      esc(by) +
      '</span><span class="sp-rc-news-s">' +
      esc(when + length(rec)) +
      '</span></span></button><ol class="sp-rc-parts">' +
      rec.parts.map((p: RecPart, i: number) => partRow(rec, p, i)).join('') +
      '</ol><div class="sp-rc-two"><button type="button" class="sp-btn sp-btn-tint sp-rc-all" data-act="rc-play" data-play="all:' +
      esc(c.p.id) +
      '" data-key="all:' +
      esc(c.p.id) +
      '" data-name="Your Recording" aria-label="Play All"><span class="sp-rec-play-on">' +
      U.play(18) +
      '</span><span class="sp-rec-play-off">' +
      U.icon('pause', 18, 2.6) +
      '</span>Play All</button>' +
      (rec.canUnsend ? btn('line', 'rc-unsend', 'undo', 'Withdraw', c) : '') +
      '</div>' +
      said(c)
    );
  }

  /** Past the due date (artboard 24).*/
  function late(c: RecCardInput) {
    return (
      '<div class="sp-rc-late">' +
      U.icon('clock', 20, 2.2) +
      '<span>' +
      esc('Was due ' + X().dayWords(c.p.dueDate)) +
      '</span></div><div class="sp-rc-row"><span class="sp-rc-chip">Saved · Not Handed In</span><span class="sp-rc-num">' +
      esc(M().fmt(M().total(c.rec.parts)) + ' in All') +
      '</span></div>' +
      btn('primary', 'rc-send', 'send', 'Hand In Saved Parts', c) +
      btn('tint', 'rc-open', 'mic', 'Record Another Part', c) +
      said(c)
    );
  }

  /** Closed and never sent (artboard 25).*/
  function closed(c: RecCardInput) {
    const n = c.rec.parts.length;
    const on = c.rec.closesOn || (c.p.send && c.p.send.closesOn) || '';
    return (
      '<div class="sp-rc-box"><span class="sp-rc-lead">' +
      esc(n === 1 ? 'Your saved part was never handed in.' : 'Your ' + n + ' saved parts were never handed in.') +
      '</span><span class="sp-rc-note">' +
      esc((on ? 'This assignment closed ' + X().shortDay(on) : 'This assignment is closed') + '. Ask your teacher.') +
      '</span><div class="sp-rc-row sp-rc-row-play">' +
      playBtn('all:' + c.p.id, 'your saved parts', 16) +
      '<span class="sp-rc-num">' +
      esc(length(c.rec)) +
      '</span></div></div>'
    );
  }

  /** Returned for revision: the way into the revision screen (artboard 22).*/
  function revise(c: RecCardInput) {
    const by = c.rec.revise && c.rec.revise.sendBy;
    return (
      '<div class="sp-rc-late sp-rc-revise">' +
      U.icon('redo', 22, 2) +
      '<span class="sp-rc-late-words"><b>Returned for Revision</b>' +
      (by ? '<span>' + esc('Hand it in again by ' + X().dayWords(by)) + '</span>' : '') +
      '</span></div>' +
      btn('primary', 'rc-revise', 'redo', 'Revise Recording', c)
    );
  }

  return { unfinished: unfinished, partner: partner, sent: sent, late: late, closed: closed, revise: revise };
})();

window.RecCardView = RecCardView; // bridge until the classic files that read it import it
