// @ts-check
/* team-data.js — Work Together on the student's page: the student's own group on one piece
   (docs/plans/audio-submissions-plan.md, "The teams seam"). Behind the build flag workTogether.

   Every call returns a Promise. TeamData.get(aid) answers
     { state: 'none' | 'asking' | 'ok' | 'no', code, members, canStart, needsOk, max, byTeacher, alreadySent,
       invite, last }
   members: [{ id, name, initials, joinedAt, isMe, startedIt, invited }], in the order they joined, then those asked
   in by Same Group as Last Time who have not accepted (invited: true; not in the group, they see and share nothing).
   invite: { from, members } when a group has asked this student in: TeamData.accept(aid) joins it (the limits and
   refusals of a join), TeamData.decline(aid) says no. Nobody is put in a group without their own act (decision
   docs/decisions/2026-12-01-work-together-privacy.md).
   alreadySent: the student has sent work on the piece, so cannot start, join or accept (already_sent): Unsend first.
   state 'asking': the group works now and waits for the teacher's OK ('Yes, With My OK').
   state 'no': the teacher said No; the group is gone and each student keeps what they added.
   byTeacher: the student is in a group the teacher made (no code; nothing here changes it).
   last: { members, fromTitle } — the student's last group in this class, for Same Group as Last Time.
   A refused call rejects with an Error whose `code` is one of TeamData.REFUSALS.

   A real card asks window.TeamDataLive (s/team-data-live.js, the student-submit routes team,
   team-start, team-join, team-leave, team-remove, team-again). Demo Mode asks window.TeamDataDemo
   (s/team-data-demo.js), a small made-up world in memory set by TeamData.demo(preset): none, started,
   waiting, ok, refused, closed, invited (Jordan's group has asked Cece in), sent (Cece has sent work). */
(function () {
  'use strict';
  var LETTERS = 'BCDFGHJKMNPQRSTVWXYZ'; // no vowels, no I, O or L: a code nobody misreads
  var TRIES_PER_HOUR = 10;
  var HOUR_MS = 60 * 60 * 1000;
  var MIN_MS = 60 * 1000;
  var REFUSALS = [
    'wrong_code',
    'full',
    'closed',
    'too_many_tries',
    'already_in_group',
    'not_in_group',
    'not_allowed',
    'no_last_group',
    'already_sent',
    'not_invited',
    'graded',
    'off',
    'signed_out',
  ];

  /** @type {any} */ var S = null; // the page's state (s/student.js), when the page is loaded

  /* ── The calls ─────────────────────────────────────────────── */

  function flagOn() {
    var BF = /** @type {any} */ (window).BuildFlags;
    return !!(BF && BF.on('workTogether'));
  }

  function isDemo() {
    return !S || !!S.demo;
  }

  /** The live half for a real card, or null when there is none to ask. */
  function live() {
    var L = /** @type {any} */ (window).TeamDataLive;
    return !isDemo() && L ? L : null;
  }

  // The Demo Mode half, loaded after this file.
  function D() {
    return /** @type {any} */ (window).TeamDataDemo;
  }

  function refuse(code) {
    var err = /** @type {Error & { code: string }} */ (new Error(code));
    err.code = code;
    return Promise.reject(err);
  }

  function call(name, args) {
    if (!flagOn()) return refuse('off');
    if (!isDemo()) {
      var L = live();
      return L ? L[name].apply(L, args) : refuse('signed_out');
    }
    return D()[name].apply(null, args);
  }

  /** Two letters for a name: the first and last words' first letters. */
  function initials(name) {
    var words = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!words.length) return '?';
    var last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (words[0].charAt(0) + last).toUpperCase();
  }

  function offAnswer() {
    return {
      state: 'none',
      code: null,
      members: [],
      canStart: false,
      needsOk: false,
      max: null,
      byTeacher: false,
      alreadySent: false,
      invite: null,
      last: null,
    };
  }

  /** What a student typed, as a code: capitals, the code's letters only, four at most. */
  function cleanCode(text) {
    var out = '';
    String(text || '')
      .toUpperCase()
      .split('')
      .forEach(function (ch) {
        if (out.length < 4 && LETTERS.indexOf(ch) >= 0) out += ch;
      });
    return out;
  }

  var api = {
    REFUSALS: REFUSALS,
    LETTERS: LETTERS,
    cleanCode: cleanCode,
    initials: initials,
    get: function (/** @type {string} */ aid) {
      if (!flagOn()) return Promise.resolve(offAnswer());
      return call('get', [aid]);
    },
    start: function (/** @type {string} */ aid) {
      return call('start', [aid]);
    },
    join: function (/** @type {string} */ aid, /** @type {string} */ code) {
      return call('join', [aid, code]);
    },
    leave: function (/** @type {string} */ aid) {
      return call('leave', [aid]);
    },
    remove: function (/** @type {string} */ aid, /** @type {string} */ memberId) {
      return call('remove', [aid, memberId]);
    },
    again: function (/** @type {string} */ aid) {
      return call('again', [aid]);
    },
    /** Join the group that asked this student in (Same Group as Last Time), without typing its code. */
    accept: function (/** @type {string} */ aid) {
      return call('accept', [aid]);
    },
    decline: function (/** @type {string} */ aid) {
      return call('decline', [aid]);
    },
    /** Demo Mode: start every piece again from a preset (none, started, waiting, ok, refused, closed). */
    demo: function (/** @type {string} */ preset) {
      D().reset(preset || 'none');
    },
  };

  /** @type {any} */ (window).TeamData = api;

  // The page's state, handed over again at every sign-out: a new student starts from no group.
  var SP = /** @type {any} */ (window).StudentPage;
  if (SP && typeof SP.addScreens === 'function') {
    SP.addScreens({
      file: 'team-data',
      render: {},
      share: function (/** @type {any} */ state) {
        if (state !== S && D()) D().reset(null);
        S = state;
      },
    });
  }
})();
