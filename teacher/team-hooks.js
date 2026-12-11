// @ts-check
/* team-hooks.js — where Work Together's teacher screens meet today's pages (docs/plans/audio-submissions-plan.md,
   G3). Each page calls one of these where it draws; with the build flag workTogether off every one answers
   an empty string and does nothing, so the pages are as they were.

   TeamHooks.menuItem(cid, a, itemFn)   the assignment card's ⋯ menu: "Change Groups" (artboard 58)
   TeamHooks.cardButton(cid, a)         "3 Groups Asking" on the card while any group is asking (artboard 71)
   TeamHooks.inboxCards(cid)            the Dashboard Inbox's "Asking to Work Together" cards (artboard 73)
   TeamHooks.changed(cid, result?)      groups were answered or changed: the buttons and cards are brought up to
                                        date, and the Assignments page is drawn again when groups moved
   A click on any of them opens the dialog (TeamAsking, TeamChangeDialog). */
import { TeamAsking } from './team-asking.js';
import { TeamChangeDialog } from './team-change.js';
import { TeamTeacherModel } from './team-teacher-model.js';
import { esc } from '../shared/html.js';

export const TeamHooks = (function () {
  'use strict';

  var PEOPLE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18 14a6.5 6.5 0 0 1 3.5 6"></path></svg>';
  /** What was last asked of TeamRequests.asking, by class: the Inbox card draws from it. @type {Record<string, any[]>} */
  var _asks = {};
  /** @type {Record<string, number>} */
  var _warmed = {};
  var WARM_MS = 30000;

  function on() {
    var BF = /** @type {any} */ (window).BuildFlags;
    return !!(BF && BF.on('workTogether')) && typeof TeamRequests !== 'undefined';
  }

  /** @param {number} n */
  function label(n) {
    return n + (n === 1 ? ' Group Asking' : ' Groups Asking');
  }

  /** Reads who is asking, at most every 30 s; `force` reads now. Then every drawn button is brought up to date.
   * @param {string} cid @param {boolean} [force] @returns {Promise<any>} */
  function load(cid, force) {
    if (!force && _warmed[cid] && Date.now() - _warmed[cid] < WARM_MS) return Promise.resolve(_asks[cid]);
    _warmed[cid] = Date.now();
    return Promise.resolve(TeamRequests.refresh(cid))
      .then(function () {
        return TeamRequests.asking(cid);
      })
      .then(
        function (list) {
          _asks[cid] = list;
          sync(cid);
          return list;
        },
        function () {
          return [];
        },
      );
  }

  /* ── The card's ⋯ menu and its button ──────────────────────── */

  /** @param {string} cid @param {any} a @param {(attrs: string, icon: string | null, label: string, cls?: string) => string} itemFn */
  function menuItem(cid, a, itemFn) {
    if (!on() || !a || a.isDraft || TeamTeacherModel.isQuiz(cid, a.id)) return '';
    return itemFn(
      'data-team-act="change" data-cid="' + esc(cid) + '" data-aid="' + esc(a.id) + '"',
      PEOPLE,
      'Change Groups',
      'team-menu-change',
    );
  }

  /** @param {string} cid @param {string} aid */
  function buttonHtml(cid, aid) {
    var n = TeamRequests.count(cid, aid);
    if (!n || TeamTeacherModel.isQuiz(cid, aid)) return '';
    return (
      '<button type="button" class="assess-grade-work-btn team-ask-btn" data-team-act="asking" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(aid) +
      '">' +
      PEOPLE +
      label(n) +
      '</button>'
    );
  }

  /** @param {string} cid @param {any} a */
  function cardButton(cid, a) {
    if (!on() || !a) return '';
    void load(cid);
    return buttonHtml(cid, a.id);
  }

  /* ── The Inbox card ────────────────────────────────────────── */

  /** @param {string} cid @param {any} piece */
  function inboxCard(cid, piece) {
    var n = piece.groups.length;
    var first = piece.groups[0].members.slice(0, 3);
    var faces = first
      .map(function (/** @type {any} */ m, /** @type {number} */ i) {
        return '<span class="tt-face ' + TeamTeacherModel.faceClass(i) + '">' + esc(m.initials) + '</span>';
      })
      .join('');
    var attrs = ' data-team-act="asking" data-cid="' + esc(cid) + '" data-aid="' + esc(piece.assessmentId) + '"';
    var layers = Math.min(2, n);
    var back = layers > 1 ? '<span class="dash-inbox-stack-layer" style="--k:2"></span>' : '';
    return (
      '<div class="dash-inbox-stack-group tt-ask-card" data-team-card="' +
      esc(piece.assessmentId) +
      '">' +
      '<button type="button" class="dash-inbox-stack team-ask-stack"' +
      attrs +
      ' aria-label="' +
      esc(piece.title + ', ' + label(n) + ' to work together. See them.') +
      '">' +
      back +
      '<span class="dash-inbox-stack-layer" style="--k:1"></span><span class="dash-inbox-stack-sheet team-ask-sheet">' +
      '<span class="team-faces">' +
      faces +
      '</span><span class="team-ask-label">Asking to Work Together</span>' +
      '<span class="team-ask-piece">' +
      esc(piece.title) +
      '</span></span>' +
      '<span class="dash-inbox-stack-count" aria-hidden="true">' +
      n +
      '</span></button>' +
      '<div class="dash-inbox-stack-cap"><button type="button" class="team-see"' +
      attrs +
      '>' +
      PEOPLE +
      'See ' +
      n +
      (n === 1 ? ' Group' : ' Groups') +
      '</button></div></div>'
    );
  }

  /** The cards for the pieces asking, a quiz never among them.
   * @param {string} cid */
  function cardsFor(cid) {
    return (_asks[cid] || [])
      .filter(function (p) {
        return !TeamTeacherModel.isQuiz(cid, p.assessmentId);
      })
      .map(function (p) {
        return inboxCard(cid, p);
      })
      .join('');
  }

  /** @param {string} cid */
  function inboxCards(cid) {
    if (!on()) return '';
    void load(cid);
    return cardsFor(cid);
  }

  /* ── Keeping what is drawn up to date ──────────────────────── */

  /** Cards and Inbox cards on the page now, from what was last read.
   * @param {string} cid */
  function sync(cid) {
    document.querySelectorAll('.assess-card[id^="ac-"]').forEach(function (card) {
      var head = card.querySelector('.assess-header');
      var date = head && head.querySelector('.assess-date');
      if (!head || !date) return;
      head.querySelectorAll('.team-ask-btn').forEach(function (b) {
        b.remove();
      });
      var html = buttonHtml(cid, card.id.slice(3));
      // html-safe: built by buttonHtml
      if (html) date.insertAdjacentHTML('afterend', html);
    });
    syncInbox(cid);
  }

  /** The Dashboard Inbox: the cards are put in or taken out in place; when that changes whether the tile is
   * the one-line "All Caught Up" one, the Dashboard is drawn again.
   * @param {string} cid */
  function syncInbox(cid) {
    var html = cardsFor(cid);
    var page = /** @type {any} */ (window).PageDashboard;
    var tile = document.getElementById('dash-inbox');
    if (!tile || tile.querySelector('.dash-inbox-stacks.has-open')) return;
    var cards = tile.querySelector('.dash-inbox-stacks-cards');
    var drawn = cards ? cards.querySelectorAll('.tt-ask-card').length > 0 : false;
    var quiet = tile.classList.contains('is-quiet');
    if ((quiet && html) || (!html && drawn)) {
      if (page && page.render) page.render();
      return;
    }
    if (!cards) return;
    var now = Array.prototype.map
      .call(cards.querySelectorAll('.tt-ask-card'), function (c) {
        return c.outerHTML;
      })
      .join('');
    if (html === now) return;
    cards.querySelectorAll('.tt-ask-card').forEach(function (c) {
      c.remove();
    });
    // html-safe: built by inboxCard
    cards.insertAdjacentHTML('afterbegin', html);
    if (window.DashRowSize) DashRowSize.apply();
  }

  /** @param {string} cid @param {any} [result] */
  function changed(cid, result) {
    if (!on()) return;
    load(cid, true);
    var page = /** @type {any} */ (window).PageAssignments;
    if (result && page && document.querySelector('#main .assess-card')) page.render();
  }

  // Captured, so a tap on the card's button does not also open or close the card it sits in.
  document.addEventListener(
    'click',
    function (e) {
      var el = /** @type {HTMLElement | null} */ (e.target && /** @type {any} */ (e.target).closest('[data-team-act]'));
      if (!el || !on()) return;
      var cid = el.getAttribute('data-cid') || '';
      var aid = el.getAttribute('data-aid') || '';
      if (el.getAttribute('data-team-act') === 'asking') {
        e.stopPropagation();
        void TeamAsking.open(cid, aid);
      } else TeamChangeDialog.open(cid, aid);
    },
    true,
  );

  return { menuItem: menuItem, cardButton: cardButton, inboxCards: inboxCards, changed: changed };
})();

window.TeamHooks = TeamHooks; // bridge until the classic files that read it import it
