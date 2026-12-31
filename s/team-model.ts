// @ts-check
/* team-model.js — Work Together on the student's page: the pure parts (docs/plans/audio-submissions-plan.md,
   "The teams seam"; artboards 59, 60, 69, 70). The four code boxes, the plain sentences for every refusal, the
   rows of the group, and which screen a group's state draws. No page, no data: s/team-view.js draws them and
   s/team.js wires them. Behind the build flag workTogether (the callers check it). */
export type TeamRow = { id: string; name: string; badge: string; when: string; canRemove: boolean };

export const TeamModel = (function () {
  'use strict';

  const LEN = 4;

  const MESSAGES: Record<string, string> = {
    wrong_code: 'This code does not match a group on this assignment. Check the four letters and try again.',
    full: 'This group is full.',
    closed: 'This assignment is closed, so groups cannot be created or joined now.',
    too_many_tries: 'Too many attempts. Wait a few minutes, then try again.',
    already_in_group: 'You are already in a group on this assignment.',
    not_allowed: 'Groups are not turned on for this assignment.',
    already_sent: 'This work is already handed in. Withdraw it first to work together.',
    not_in_group: 'You are no longer in this group.',
    graded: 'Grading has started, so the group cannot be changed now.',
    off: 'Groups are not turned on for this page.',
    signed_out: 'You are signed out. Scan or type your card to open your page again.',
    network: 'FullVision could not be reached. Check the internet connection and try again.',
  };

  /** A plain sentence for a refusal (an Error with a `code`), or for anything else that went wrong.*/
  function message(err: { code?: unknown; message?: unknown } | null | undefined) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : '';
    if (MESSAGES[code]) return MESSAGES[code];
    return err && err.message === 'not_ready' ? MESSAGES.network : 'The change was not saved. Try again.';
  }

  /** What a student typed, as a code: capitals, the code's letters only, four at most.*/
  function clean(text: string) {
    const T = window.TeamData;
    return T && T.cleanCode
      ? T.cleanCode(text)
      : String(text || '')
          .toUpperCase()
          .slice(0, LEN);
  }

  /** The four boxes for a code: each its letter ('' when empty) and whether it is the one the next letter goes in.*/
  function boxes(code: string) {
    const text = clean(code);
    const out = [];
    for (let i = 0; i < LEN; i++) out.push({ ch: text.charAt(i), active: i === Math.min(text.length, LEN - 1) });
    return out;
  }

  /** Can this code be tried?*/
  function complete(code: string) {
    return clean(code).length === LEN;
  }

  /** The time a person joined, as the artboard writes it: "9:41".*/
  function clock(iso: string) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const h = d.getHours() % 12 || 12;
    return h + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /**
   * The group's people as rows: you first as "You", and Remove on everyone else.
   **/
  function rows(st: TeamState): TeamRow[] {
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

  /** In Your Group · 3*/
  function heading(st: TeamState) {
    return 'In Your Group · ' + (st.members || []).length;
  }

  /** Which screen a group's state draws: join (in none), waiting (asking the teacher), code (OK'd or no OK needed), refused.*/
  function layout(st: TeamState | null) {
    const s = st ? st.state : 'none';
    return s === 'asking' ? 'waiting' : s === 'ok' ? 'code' : s === 'no' ? 'refused' : 'join';
  }

  /** The big button under the people: the artboard's, on a piece that takes a recording; Add Work otherwise.*/
  function primaryLabel(takesRecording: boolean) {
    return takesRecording ? 'Start Group Recording' : 'Add Work';
  }

  /** You Already Have 1 Part*/
  function partsTitle(n: number) {
    return 'You Already Have ' + n + (n === 1 ? ' Part' : ' Parts');
  }

  /** Whether the Work Together block shows: the student can start a group, is in one, or was just told No.*/
  function offered(st: TeamState | null | undefined) {
    return !!st && !st.byTeacher && (st.canStart || st.state === 'asking' || st.state === 'ok');
  }

  /** The line under a group the teacher said No to. */
  const REFUSED = 'Your teacher did not approve the group. Each member keeps the work they added.';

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
