// @ts-check
/* rec-revise-view.js — Returned for Revision (artboard 22), drawn: the send-by date, each part with how
   many comments it has and the comments on it, Record Again and Edit on the student's own parts, a
   partner's part marked as theirs, and Send Again. Pure drawing (docs/plans/audio-submissions-plan.md,
   slice A4): `H` is s/rec-revise.js's state { aid, rec, comments, criteria, sendBy, now, zone, msg }. */
import { esc } from '../shared/html.ts';

import type { RecReviseState } from './rec-revise.ts';
export const RecReviseView = (function () {
  'use strict';
  const U = window.RecUi;
  const M = U.M;
  const X = U.X;
  const LOCK =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>';

  /** The notice under the title.*/
  function notice(H: RecReviseState) {
    const by = H.sendBy ? 'Hand it in again by ' + X().dayWords(H.sendBy) : '';
    const fix = H.rec.revise && H.rec.revise.fix;
    return (
      '<div class="sp-rcr-notice">' +
      U.icon('redo', 22, 2) +
      '<div class="sp-rcr-notice-words"><span class="sp-rcr-notice-h">Returned for Revision</span>' +
      (by ? '<span class="sp-rcr-notice-s">' + esc(by) + '</span>' : '') +
      (fix ? '<span class="sp-rcr-notice-s">' + esc(fix) + '</span>' : '') +
      '</div></div>'
    );
  }

  /**
   * One comment on a part.
   **/
  function comment(H: RecReviseState, c: RecComment) {
    const crit = H.criteria.filter((x: RecCriterion) => x.id === c.crit)[0];
    return (
      '<div class="sp-rcr-comment"><span class="sp-rcl-head"><span class="sp-rcl-t">' +
      esc(M().fmt(c.at)) +
      '</span>' +
      (crit ? '<span class="sp-rcl-crit">' + esc(crit.name) + '</span>' : '') +
      '</span><span class="sp-rcl-text">' +
      esc(c.text) +
      '</span></div>'
    );
  }

  /**
   * "Redone Today" on a part recorded since it came back.
   **/
  function redoneTag(H: RecReviseState, p: RecPart) {
    const ret = H.rec.revise && H.rec.revise.returnedAt;
    if (!X().redone(p, ret)) return '';
    const day = X().dayIn(p.at, H.zone) === X().dayIn(H.now, H.zone) ? 'Today' : X().shortDay(X().dayIn(p.at, H.zone));
    return '<span class="sp-rcr-redone">Redone ' + esc(day) + '</span>';
  }

  /**
   * What the student can do to a part that has comments.
   **/
  function actions(H: RecReviseState, p: RecPart) {
    const rec = H.rec;
    if (p.by !== rec.me) {
      const who = rec.members.length === 2 ? 'Your partner' : U.who(rec, p.by);
      return '<div class="sp-rcr-lock">' + LOCK + esc(who + ' redoes this part.') + '</div>';
    }
    const attrs = ' data-part="' + esc(p.id) + '"';
    return (
      '<div class="sp-rc-two">' +
      U.btn('tint', 'rcr-again', 'mic', 'Record Again', attrs) +
      (window.RecEdit ? U.btn('line', 'rcr-edit', 'edit', 'Edit', attrs) : '') +
      '</div>'
    );
  }

  /**
   * One part.
   **/
  function part(H: RecReviseState, p: RecPart, i: number) {
    const rec = H.rec;
    const mine = X().onPart(H.comments, rec.parts, p.id);
    const name = M().label(p, i + 1);
    const who = p.by === rec.me ? 'You' : rec.members.length === 2 ? 'Your Partner' : U.who(rec, p.by);
    return (
      '<li class="sp-rcr-part" data-part="' +
      esc(p.id) +
      '"><div class="sp-rcr-top">' +
      window.RecHome.playBtn('part:' + p.id, name, '', 18).replace('data-act="rec-play"', 'data-act="rcr-play"') +
      '<div class="sp-rcr-words"><span class="sp-rcr-name">' +
      esc(name) +
      redoneTag(H, p) +
      '</span><span class="sp-rcr-line">' +
      esc(who + ' · ' + M().fmt(M().partMs(p))) +
      '</span></div><span class="sp-rcr-count' +
      (mine.length ? ' is-some' : '') +
      '">' +
      esc(X().countWords(mine.length)) +
      '</span></div>' +
      mine.map((c: RecComment) => comment(H, c)).join('') +
      (mine.length ? actions(H, p) : '') +
      '</li>'
    );
  }

  /**
   * The screen.
   **/
  function html(H: RecReviseState): string {
    return (
      '<main class="sp-main sp-rec sp-rcr"><button type="button" class="sp-rcl-back" data-act="rcr-back">' +
      U.icon('back', 20, 2.2) +
      'Assignments</button><h1 class="sp-rcl-h sp-rcr-h" id="sp-rcr-title" tabindex="-1">' +
      esc(H.title) +
      '</h1>' +
      notice(H) +
      '<ol class="sp-rcr-parts">' +
      H.rec.parts.map((p: RecPart, i: number) => part(H, p, i)).join('') +
      '</ol><div class="sp-rec-foot-plain">' +
      (H.msg ? '<p class="sp-msg" role="alert">' + esc(H.msg) + '</p>' : '') +
      U.btn('primary', 'rcr-send', 'send', 'Hand In Again') +
      '</div></main>'
    );
  }

  return { html: html };
})();

window.RecReviseView = RecReviseView; // bridge until the classic files that read it import it
