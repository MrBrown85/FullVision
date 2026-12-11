// @ts-check
/* dash-bulletins-strip.js — the Bulletins tile with nothing to show: one 56 px
   strip, the title, what there is to say (Nothing Posted Yet, or that the
   Student Page is off) and the two ways in (board "Dashboard Row, Revised
   After Review", Nov 28 2026). DashBulletins draws it for its 'empty' and
   'pageoff' modes; the Inbox or Recent Assessments takes the rest of the column. */
import { esc } from '../shared/html.js';

export const DashBulletinsStrip = (function () {
  'use strict';

  /** The strip.
   * @param {string} cid @param {{ mode: string, offered: boolean }} m @param {string} pageOffLine */
  // html-safe: fixed words, the class's address esc()'d
  function html(cid, m, pageOffLine) {
    var q = '/bulletins?course=' + encodeURIComponent(cid);
    var say =
      m.mode === 'pageoff'
        ? esc(pageOffLine) +
          ' <a role="link" tabindex="0" data-href="' +
          esc('/dashboard?course=' + encodeURIComponent(cid) + '&manage=student-page') +
          '">Class Settings →</a>'
        : 'Nothing Posted Yet';
    var actions = m.offered
      ? '<button type="button" class="btn btn-ghost dash-bulletins-write" data-dash-bulletins-go="' +
        esc(q + '&write=1') +
        '">Write a Bulletin</button><a class="dash-bulletins-open" role="link" tabindex="0" data-href="' +
        esc(q) +
        '">Open Bulletins →</a>'
      : '';
    return (
      '<section class="dash-bulletins-tile is-strip" data-bul="empty" aria-labelledby="dash-bulletins-title"><h2 class="dash-bulletins-title" id="dash-bulletins-title">Bulletins</h2><span class="dash-bulletins-strip-say">' +
      say +
      '</span><span class="dash-bulletins-actions">' +
      actions +
      '</span></section>'
    );
  }

  return { html: html };
})();

window.DashBulletinsStrip = DashBulletinsStrip; // bridge until dash-bulletins.js imports it
