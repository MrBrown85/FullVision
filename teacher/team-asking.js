// @ts-check
/* team-asking.js — Groups Asking (artboard 71): "3 Groups Asking to Work Together", the dialog the assignment
   card's button and the Inbox card open. Each group is its faces, names and what it has added so far, with Say
   No, Change (Change Groups on that group, artboard 58), OK, then Later and OK All 3. Answers go through
   TeamRequests.answer and okAll; the list empties as groups are answered, and the dialog closes with the last.
   Behind the build flag workTogether.

   TeamAsking.open(cid, aid)   draws the dialog for one piece; false when no group is asking on it. */
window.TeamAsking = (function () {
  'use strict';

  var CHECK =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>';
  var CROSS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18"></path><path d="M6 6l12 12"></path></svg>';
  var PENCIL =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>';

  /** @param {any} g @param {boolean} marked @returns {string} */
  function rowHtml(g, marked) {
    var chips = g.members
      .map(function (/** @type {any} */ m, /** @type {number} */ i) {
        return (
          '<span class="team-chip"><span class="team-face ' +
          TeamTeacherModel.faceClass(i) +
          '">' +
          esc(m.initials) +
          '</span>' +
          esc(m.name) +
          '</span>'
        );
      })
      .join('');
    return (
      '<div class="team-ask-row" data-team-id="' +
      esc(g.id) +
      '" data-team-asked="' +
      esc(g.askedAt || '') +
      '"><div class="team-ask-main">' +
      '<div class="team-chips">' +
      chips +
      '</div><span class="team-ask-note">' +
      esc(TeamTeacherModel.noteOf(g, false)) +
      '</span>' +
      (marked ? '<span class="team-ask-changed">Changed · Check Again</span>' : '') +
      '</div>' +
      '<button type="button" class="team-btn team-btn-no" data-team="no">' +
      CROSS +
      'Say No</button>' +
      '<button type="button" class="team-btn" data-team="change">' +
      PENCIL +
      'Change</button>' +
      '<button type="button" class="team-btn team-btn-ok" data-team="ok">' +
      CHECK +
      'OK</button></div>'
    );
  }

  /** @param {any} piece @param {string} course @param {string} [markId] @returns {string} */
  function innerHtml(piece, course, markId) {
    var n = piece.groups.length;
    return (
      '<div class="team-head"><div class="team-head-text"><span class="team-title" id="team-ask-title">' +
      n +
      (n === 1 ? ' Group Asking' : ' Groups Asking') +
      ' to Work Together</span><span class="team-sub">' +
      esc(piece.title + (course ? ' · ' + course : '')) +
      '</span></div>' +
      '<button type="button" class="team-x" data-team="later" aria-label="Close">' +
      CROSS +
      '</button></div>' +
      '<div class="team-body team-ask-list">' +
      piece.groups
        .map(function (/** @type {any} */ g) {
          return rowHtml(g, g.id === markId);
        })
        .join('') +
      '</div>' +
      '<div class="team-foot"><span class="team-grow"></span>' +
      '<button type="button" class="team-btn team-btn-quiet" data-team="later">Later</button>' +
      '<button type="button" class="team-btn team-btn-primary" data-team="okall" data-team-first>' +
      CHECK +
      (n === 1 ? 'OK' : 'OK All ' + n) +
      '</button></div>'
    );
  }

  /** @param {string} cid @param {string} aid */
  function open(cid, aid) {
    return load(cid, aid).then(function (piece) {
      if (!piece) return false;
      var course = (typeof COURSES !== 'undefined' && COURSES[cid] && COURSES[cid].name) || '';
      var dlg = TeamDialog.open({
        id: 'team-asking',
        width: 760,
        labelledBy: 'team-ask-title',
        html: innerHtml(piece, course),
      });
      wire(dlg, cid, aid, course);
      return true;
    });
  }

  /** @param {string} cid @param {string} aid */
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

  /** Draws the list again from what is still asking; the dialog closes with the last group.
   * @param {{ el: HTMLElement, close: () => void }} dlg @param {string} cid @param {string} aid @param {string} course @param {string} [markId] */
  function refresh(dlg, cid, aid, course, markId) {
    return load(cid, aid).then(function (piece) {
      if (window.TeamHooks) TeamHooks.changed(cid);
      if (!piece) return dlg.close();
      var box = dlg.el.querySelector('.team-dialog');
      // html-safe: innerHtml escapes every name and title
      if (box) box.innerHTML = innerHtml(piece, course, markId);
      var first = /** @type {HTMLElement | null} */ (dlg.el.querySelector('[data-team-first]'));
      if (first) first.focus({ preventScroll: true });
    });
  }

  /** @param {{ el: HTMLElement, close: () => void }} dlg @param {string} cid @param {string} aid @param {string} course */
  function wire(dlg, cid, aid, course) {
    var busy = false;
    dlg.el.addEventListener('click', function (e) {
      var btn = /** @type {HTMLElement | null} */ (/** @type {any} */ (e.target).closest('[data-team]'));
      if (!btn || busy) return;
      var kind = btn.getAttribute('data-team');
      var row = /** @type {HTMLElement | null} */ (btn.closest('[data-team-id]'));
      var id = row ? row.getAttribute('data-team-id') || '' : '';
      // The group as the teacher saw it: one that changed since is refused with `changed` and drawn again.
      var asked = row ? row.getAttribute('data-team-asked') || '' : '';
      if (kind === 'later') return dlg.close();
      if (kind === 'change') {
        dlg.close();
        if (window.TeamChangeDialog) TeamChangeDialog.open(cid, aid, { focusTeam: id, then: reopen });
        return;
      }
      busy = true;
      var done =
        kind === 'okall'
          ? TeamRequests.okAll(cid, aid)
          : TeamRequests.answer(cid, aid, id, kind === 'no' ? 'no' : 'ok', asked);
      done.then(
        function () {
          busy = false;
          return refresh(dlg, cid, aid, course);
        },
        function (/** @type {any} */ err) {
          busy = false;
          // A group gained or lost someone after this list was drawn: it is drawn again, and that group asks again.
          var changed = err && err.code === 'changed';
          return refresh(dlg, cid, aid, course, changed ? (err.teamId ? err.teamId : id) : '');
        },
      );
    });
    /** Back from Change Groups: the list again if a group is still asking. */
    function reopen() {
      open(cid, aid);
      if (window.TeamHooks) TeamHooks.changed(cid);
    }
  }

  return { open: open };
})();
