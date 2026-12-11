// @ts-check
/* team-phone.js — Groups Asking on the phone (artboard 72): a "3 Groups Asking" pill on the Grade tab's assignment
   row that opens the same list as a bottom sheet, with OK All 3 and, per group, Say No, Change and OK. Change
   opens a short list to move one student (team-phone-change.js). Behind the build flag workTogether; with it
   off nothing here draws.

   TeamPhone.pill(cid, a)         the row's pill, or '' with nothing asking
   TeamPhone.open(cid, aid)       the sheet; false when no group is asking on the piece
   TeamPhone.changed(cid)         groups were answered or changed: the rows' pills are brought up to date */
import { esc } from '../shared/html.js';

export const TeamPhone = (function () {
  'use strict';

  var PEOPLE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18 14a6.5 6.5 0 0 1 3.5 6"></path></svg>';
  var CHECK =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>';
  var CROSS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18"></path><path d="M6 6l12 12"></path></svg>';
  var PENCIL =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>';
  var WARM_MS = 30000;
  var _warmed = 0;

  function on() {
    var BF = /** @type {any} */ (window).BuildFlags;
    return !!(BF && BF.on('workTogether')) && typeof TeamRequests !== 'undefined';
  }

  /** @param {number} n */
  function label(n) {
    return n + (n === 1 ? ' Group Asking' : ' Groups Asking');
  }

  /** @param {string} cid @param {string} aid */
  function pillHtml(cid, aid) {
    var n = TeamRequests.count(cid, aid);
    if (!n) return '';
    return (
      '<button type="button" class="m-tg-team" data-team-act="asking" data-cid="' +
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
  function pill(cid, a) {
    if (!on() || !a) return '';
    if (Date.now() - _warmed > WARM_MS) {
      _warmed = Date.now();
      Promise.resolve(TeamRequests.refresh(cid)).then(
        function () {
          changed(cid);
        },
        function () {},
      );
    }
    return pillHtml(cid, a.id);
  }

  /** @param {string} cid */
  function changed(cid) {
    document.querySelectorAll('.m-tg-row[data-aid]').forEach(function (row) {
      var had = row.querySelector('.m-tg-team');
      var html = pillHtml(cid, row.getAttribute('data-aid') || '');
      if (had) had.remove();
      var box = row.querySelector('.m-tg-counts');
      // html-safe: built by pillHtml
      if (html && box) box.insertAdjacentHTML('beforeend', html);
    });
  }

  /** @param {any} g */
  function groupHtml(g) {
    var faces = g.members
      .slice(0, 3)
      .map(function (/** @type {any} */ m, /** @type {number} */ i) {
        return '<span class="tt-face ' + TeamTeacherModel.faceClass(i) + '">' + esc(m.initials) + '</span>';
      })
      .join('');
    return (
      '<div class="m-team-group" data-team-id="' +
      esc(g.id) +
      '" data-team-asked="' +
      esc(g.askedAt || '') +
      '"><div class="m-team-who"><span class="team-faces">' +
      faces +
      '</span><span class="m-team-text"><span class="m-team-names">' +
      esc(TeamTeacherModel.shortNames(g.members)) +
      '</span><span class="m-team-note">' +
      esc(TeamTeacherModel.noteOf(g, true)) +
      '</span></span></div>' +
      '<div class="m-team-btns"><button type="button" class="m-team-btn is-no" data-team="no">' +
      CROSS +
      'Say No</button>' +
      '<button type="button" class="m-team-btn" data-team="change">' +
      PENCIL +
      'Change</button>' +
      '<button type="button" class="m-team-btn is-ok" data-team="ok">' +
      CHECK +
      'OK</button></div></div>'
    );
  }

  /** @param {string} cid @param {any} piece */
  function sheetHtml(cid, piece) {
    var n = piece.groups.length;
    return (
      '<div class="m-team-sheet" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(piece.assessmentId) +
      '" role="dialog" aria-modal="true" aria-labelledby="m-team-title">' +
      '<div class="m-team-head"><div class="m-team-title-box"><span class="m-team-title" id="m-team-title">' +
      label(n) +
      '</span><span class="m-team-sub">' +
      esc(piece.title) +
      '</span></div>' +
      '<button type="button" class="m-team-all" data-team="okall">' +
      CHECK +
      (n === 1 ? 'OK' : 'OK All ' + n) +
      '</button></div>' +
      piece.groups.map(groupHtml).join('') +
      '</div>'
    );
  }

  /** @param {string} cid @param {string} aid @returns {Promise<any>} */
  function load(cid, aid) {
    return TeamRequests.asking(cid).then(
      function (list) {
        var piece = list.find(function (p) {
          return p.assessmentId === aid;
        });
        return piece && piece.groups.length ? piece : null;
      },
      function () {
        return null;
      },
    );
  }

  /** Draws the sheet's content again from what is still asking; with none left the sheet goes.
   * @param {string} cid @param {string} aid @param {string} [markId] */
  function redraw(cid, aid, markId) {
    return load(cid, aid).then(function (piece) {
      changed(cid);
      var box = document.querySelector('#m-sheet-container .m-sheet-content');
      if (!piece || !box) return MComponents.dismissSheet();
      // html-safe: sheetHtml escapes every name and title
      box.innerHTML = sheetHtml(cid, piece);
      if (markId) {
        var row = box.querySelector('[data-team-id="' + markId + '"] .m-team-note');
        if (row) row.textContent = 'Changed · Check Again';
      }
    });
  }

  /** @param {string} cid @param {string} aid */
  function open(cid, aid) {
    return load(cid, aid).then(function (piece) {
      if (!piece) return false;
      MComponents.presentSheet(sheetHtml(cid, piece));
      return true;
    });
  }

  /** @param {HTMLElement} btn @param {string} cid @param {string} aid */
  function answer(btn, cid, aid) {
    var kind = btn.getAttribute('data-team');
    var row = /** @type {HTMLElement | null} */ (btn.closest('[data-team-id]'));
    var id = row ? row.getAttribute('data-team-id') || '' : '';
    // The group as the teacher saw it: one that changed since is refused with `changed` and drawn again.
    var asked = row ? row.getAttribute('data-team-asked') || '' : '';
    if (kind === 'change') {
      if (window.TeamPhoneChange) TeamPhoneChange.open(cid, aid, id);
      return;
    }
    var done =
      kind === 'okall'
        ? TeamRequests.okAll(cid, aid)
        : TeamRequests.answer(cid, aid, id, kind === 'no' ? 'no' : 'ok', asked);
    done.then(
      function () {
        return redraw(cid, aid);
      },
      function (/** @type {any} */ err) {
        return redraw(cid, aid, err && err.code === 'changed' ? err.teamId || id : '');
      },
    );
  }

  // Captured, so a tap on the pill does not also open the row it sits in.
  window.addEventListener(
    'click',
    function (e) {
      var el = /** @type {HTMLElement | null} */ (
        e.target && /** @type {any} */ (e.target).closest('[data-team-act], .m-team-sheet [data-team]')
      );
      if (!el || !on()) return;
      e.stopPropagation();
      var sheet = el.closest('.m-team-sheet');
      if (sheet) return answer(el, sheet.getAttribute('data-cid') || '', sheet.getAttribute('data-aid') || '');
      void open(el.getAttribute('data-cid') || '', el.getAttribute('data-aid') || '');
    },
    true,
  );

  return { pill: pill, open: open, changed: changed, redraw: redraw };
})();

window.TeamPhone = TeamPhone; // bridge until the classic files that read it import it
