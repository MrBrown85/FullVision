// @ts-check
/* data-teams.js — groups students make themselves, as the teacher sees them, on the desktop and the phone
   (docs/plans/audio-submissions-plan.md, "The teams seam"). Behind the build flag workTogether with the screens.

   TeamRequests.asking(cid)          Promise of [{ assessmentId, title, groups: [TeamAsk] }]: the groups asking
                                     for the teacher's OK, by piece, the piece with the oldest ask first.
   TeamRequests.count(cid, aid?)     how many groups are asking on one piece (or the whole class), from what
                                     was last loaded; 0 with the flag off.
   TeamRequests.refresh(cid)         Promise: read again (signed in; Demo Mode has nothing to fetch).
   TeamRequests.answer(cid, aid, teamId, 'ok' | 'no', askedAt)   askedAt: the group's askedAt as the teacher saw it;
                                     a group that changed since is refused with `changed`. OK keeps the group on the piece's groups (it is there
                                     from the moment it is made); No takes it off and each student keeps
                                     what they added (call 6).
   TeamRequests.okAll(cid, aid)      OK every group asking on the piece, each as it was last loaded.
   TeamRequests.changeGroups(cid, aid, groups)   the Change Groups dialog's save. `groups` is a list of lists
                                     of student ids; a list of fewer than two is "Not in a Group". A graded
                                     student stays where they were. Answers { moved, joined, stayed }.
   TeamRequests.madeByStudents(cid, aid)   [TeamMade]: the groups students made on the piece that still stand.

   A group students make is one of the piece's groups like any other (assessment.groups, saved as
   collab_config), so grading units, the grader and the student page's group work read it unchanged. A piece
   that was Individual becomes Group; a Pair piece becomes Group with its pairs kept as groups.

   Signed in, window.TeamRequestsLive answers (shared/data-teams-live.js: list_team_requests,
   answer_team_request, change_groups); in Demo Mode, window.TeamRequestsDemo (shared/data-teams-demo.js). */
/** @type {TeamRequestsApi} */
export const TeamRequests = (function () {
  'use strict';
  'use strict';

  /** @param {string} code */
  function refuse(code) {
    var err = /** @type {Error & { code: string }} */ (new Error(code));
    err.code = code;
    return Promise.reject(err);
  }

  /* ── The calls ─────────────────────────────────────────────── */

  // The Demo Mode half (shared/data-teams-demo.js), loaded after this file.
  function D() {
    return /** @type {any} */ (window).TeamRequestsDemo;
  }

  function flagOn() {
    var BF = /** @type {any} */ (window).BuildFlags;
    return !!(BF && BF.on('workTogether'));
  }

  function live() {
    if (_isDemoSession()) return null;
    return /** @type {any} */ (window).TeamRequestsLive || null;
  }

  /**
   * @param {string} name
   * @param {unknown[]} args
   * @param {unknown} [offValue]
   */
  function ask(name, args, offValue) {
    if (!flagOn()) return offValue === undefined ? refuse('off') : Promise.resolve(offValue);
    var L = live();
    if (L) return L[name].apply(L, args);
    if (!_isDemoSession()) return offValue === undefined ? refuse('signed_out') : Promise.resolve(offValue);
    return D()[name].apply(null, args);
  }

  /**
   * @param {string} name
   * @param {unknown[]} args
   * @param {unknown} [offValue]
   */
  function now(name, args, offValue) {
    if (!flagOn()) return offValue;
    var L = live();
    if (L) return L[name].apply(L, args);
    return _isDemoSession() ? D()[name].apply(null, args) : offValue;
  }

  return {
    refuse: refuse,
    asking: function (/** @type {string} */ cid) {
      return ask('asking', [cid], []);
    },
    count: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      return now('count', [cid, aid], 0);
    },
    refresh: function (/** @type {string} */ cid) {
      return ask('refresh', [cid], null);
    },
    answer: function (
      /** @type {string} */ cid,
      /** @type {string} */ aid,
      /** @type {string} */ teamId,
      /** @type {'ok' | 'no'} */ answer,
      /** @type {string} */ askedAt,
    ) {
      if (answer !== 'ok' && answer !== 'no') return refuse('bad_answer');
      return ask('answer', [cid, aid, teamId, answer, askedAt]);
    },
    okAll: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      return ask('okAll', [cid, aid]);
    },
    changeGroups: function (/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string[][]} */ groups) {
      return ask('changeGroups', [cid, aid, groups]);
    },
    madeByStudents: function (/** @type {string} */ cid, /** @type {string} */ aid) {
      return now('madeByStudents', [cid, aid], []);
    },
  };
})();

window.TeamRequests = TeamRequests; // bridge until the classic files that read it import it
