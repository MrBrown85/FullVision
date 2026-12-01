// @ts-check
/* team-data-live.js — Work Together for a real card: TeamData's live half (s/team-data.js asks it whenever the page
   is not in Demo Mode). Each call is one student-submit route (supabase/functions/student-submit/team-routes.ts:
   team, team-start, team-join, team-leave, team-remove, team-again), asked through StudentPage.askClass for the
   student on screen. The reply's team is turned into TeamData.get's shape: camelCase names, isMe and initials made
   here. A refusal rejects with an Error whose `code` is the route's error (signed_out when there is no answer). */
(function () {
  'use strict';

  /** @param {string} code */
  function refuse(code) {
    var err = /** @type {Error & { code: string }} */ (new Error(code));
    err.code = code;
    return Promise.reject(err);
  }

  function me() {
    return /** @type {any} */ (window).TeamData.me();
  }

  /** @param {any} m @param {string} mine */
  function member(m, mine) {
    var TD = /** @type {any} */ (window).TeamData;
    return {
      id: String(m.id),
      name: String(m.name || ''),
      initials: TD.initials(m.name),
      joinedAt: m.joined_at || null,
      isMe: !!mine && String(m.id) === mine,
      startedIt: m.started_it === true,
    };
  }

  /** The route's team as TeamData.get answers it. @param {any} t */
  function fromServer(t) {
    var mine = me();
    var TD = /** @type {any} */ (window).TeamData;
    var last = t.last && Array.isArray(t.last.members) && t.last.members.length ? t.last : null;
    return {
      state: t.state,
      code: t.code || null,
      members: (Array.isArray(t.members) ? t.members : []).map(function (m) {
        return member(m, mine);
      }),
      canStart: t.can_start === true,
      needsOk: t.needs_ok === true,
      max: typeof t.max === 'number' ? t.max : null,
      byTeacher: t.by_teacher === true,
      last: last
        ? {
            members: last.members.map(function (/** @type {any} */ m) {
              return { id: String(m.id), name: String(m.name || ''), initials: TD.initials(m.name) };
            }),
            fromTitle: String(last.from_title || ''),
          }
        : null,
    };
  }

  /** @param {string} route @param {string} aid @param {Record<string, unknown>} [extra] */
  function ask(route, aid, extra) {
    var SP = /** @type {any} */ (window).StudentPage;
    if (!SP || typeof SP.askClass !== 'function') return refuse('signed_out');
    return Promise.resolve(SP.askClass(route, Object.assign({ assessment_id: aid }, extra || {}))).then(function (r) {
      if (!r || r.ok !== true || !r.team) return refuse((r && r.error) || 'signed_out');
      return fromServer(r.team);
    });
  }

  /** @type {any} */ (window).TeamDataLive = {
    // The routes s/app.js lets askClass ask (its CLASS_ROUTES takes these when it loads, after this file).
    ROUTES: { team: 1, 'team-start': 1, 'team-join': 1, 'team-leave': 1, 'team-remove': 1, 'team-again': 1 },
    get: function (/** @type {string} */ aid) {
      return ask('team', aid);
    },
    start: function (/** @type {string} */ aid) {
      return ask('team-start', aid);
    },
    join: function (/** @type {string} */ aid, /** @type {string} */ code) {
      return ask('team-join', aid, { code: /** @type {any} */ (window).TeamData.cleanCode(code) });
    },
    leave: function (/** @type {string} */ aid) {
      return ask('team-leave', aid);
    },
    remove: function (/** @type {string} */ aid, /** @type {string} */ memberId) {
      return ask('team-remove', aid, { member_id: memberId });
    },
    again: function (/** @type {string} */ aid) {
      return ask('team-again', aid);
    },
    fromServer: fromServer,
  };
})();
