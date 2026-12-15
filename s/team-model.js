// @ts-check
/* team-model.js — Work Together on the student's page: the pure parts (docs/plans/audio-submissions-plan.md,
   "The teams seam"; artboards 59, 60, 69, 70). The four code boxes, the plain sentences for every refusal, the
   rows of the group, and which screen a group's state draws. No page, no data: s/team-view.js draws them and
   s/team.js wires them. Behind the build flag workTogether (the callers check it). */
export const TeamModel = (function () {
  'use strict';

  var LEN = 4;

  /** @type {Record<string, string>} */
  var MESSAGES = {
    wrong_code: "That code doesn't match a group on this assignment. Check the four letters and try again.",
    full: 'That group is full.',
    closed: "This assignment is closed, so groups can't be made or joined now.",
    too_many_tries: 'Too many tries. Wait a while, then try again.',
    already_in_group: 'You are already in a group on this assignment.',
    not_allowed: "Your teacher hasn't turned on groups for this assignment.",
    already_sent: 'You already sent this. Unsend it first to work together.',
    not_in_group: 'You are not in that group any more.',
    graded: "Your teacher has started grading this group's work, so the group can't change now.",
    off: "Groups aren't turned on for this page.",
    signed_out: 'You are signed out. Scan or type your card to open your page again.',
    network: "Couldn't reach FullVision. Check your internet and try again.",
  };

  /** A plain sentence for a refusal (an Error with a `code`), or for anything else that went wrong. @param {any} err */
  function message(err) {
    var code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : '';
    if (MESSAGES[code]) return MESSAGES[code];
    return err && err.message === 'not_ready' ? MESSAGES.network : "That didn't work. Try again.";
  }

  /** What a student typed, as a code: capitals, the code's letters only, four at most. @param {any} text */
  function clean(text) {
    var T = /** @type {any} */ (window).TeamData;
    return T && T.cleanCode
      ? T.cleanCode(text)
      : String(text || '')
          .toUpperCase()
          .slice(0, LEN);
  }

  /** The four boxes for a code: each its letter ('' when empty) and whether it is the one the next letter goes in. @param {string} code */
  function boxes(code) {
    var text = clean(code);
    var out = [];
    for (var i = 0; i < LEN; i++) out.push({ ch: text.charAt(i), active: i === Math.min(text.length, LEN - 1) });
    return out;
  }

  /** Can this code be tried? @param {string} code */
  function complete(code) {
    return clean(code).length === LEN;
  }

  /** The time a person joined, as the artboard writes it: "9:41". @param {string} iso */
  function clock(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours() % 12 || 12;
    return h + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /** @typedef {{ id: string, name: string, badge: string, when: string, canRemove: boolean }} TeamRow */
  /** The group's people as rows: you first as "You", and Remove on everyone else. @param {TeamState} st @returns {TeamRow[]} */
  function rows(st) {
    return (st.members || []).map(function (m) {
      return {
        id: m.id,
        name: m.isMe ? 'You' : m.name,
        badge: m.isMe ? 'You' : m.initials,
        when: m.startedIt ? 'Started It' : 'Joined ' + clock(m.joinedAt),
        canRemove: !m.isMe,
      };
    });
  }

  /** In Your Group · 3 @param {TeamState} st */
  function heading(st) {
    return 'In Your Group · ' + (st.members || []).length;
  }

  /** Which screen a group's state draws: join (in none), waiting (asking the teacher), code (OK'd or no OK needed), refused. @param {TeamState | null} st */
  function layout(st) {
    var s = st ? st.state : 'none';
    return s === 'asking' ? 'waiting' : s === 'ok' ? 'code' : s === 'no' ? 'refused' : 'join';
  }

  /** The big button under the people: the artboard's, on a piece that takes a recording; Add Our Work otherwise. @param {boolean} takesRecording */
  function primaryLabel(takesRecording) {
    return takesRecording ? 'Start Recording Together' : 'Add Our Work';
  }

  /** You Already Have 1 Part @param {number} n */
  function partsTitle(n) {
    return 'You Already Have ' + n + (n === 1 ? ' Part' : ' Parts');
  }

  /** Whether the Work Together block shows: the student can start a group, is in one, or was just told No. @param {TeamState | null | undefined} st */
  function offered(st) {
    return !!st && !st.byTeacher && (st.canStart || st.state === 'asking' || st.state === 'ok');
  }

  /** The line under a group the teacher said No to. */
  var REFUSED = 'Your teacher said no to your group. Each of you keeps what you added yourself.';

  return {
    LEN: LEN,
    MESSAGES: MESSAGES,
    REFUSED: REFUSED,
    message: message,
    clean: clean,
    boxes: boxes,
    complete: complete,
    clock: clock,
    rows: rows,
    heading: heading,
    layout: layout,
    primaryLabel: primaryLabel,
    partsTitle: partsTitle,
    offered: offered,
  };
})();

window.TeamModel = TeamModel; // bridge until the classic files that read it import it
