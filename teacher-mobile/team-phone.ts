// @ts-check
/* team-phone.js — Groups Asking on the phone (artboard 72): a "3 Groups Asking" pill on the Grade tab's assignment
   row that opens the same list as a bottom sheet, with OK All 3 and, per group, Say No, Change and OK. Change
   opens a short list to move one student (team-phone-change.js). Behind the build flag workTogether; with it
   off nothing here draws.

   TeamPhone.pill(cid, aid)        the row's pill, or '' with nothing asking
   TeamPhone.open(cid, aid)       the sheet; false when no group is asking on the piece
   TeamPhone.changed(cid)         groups were answered or changed: the rows' pills are brought up to date */
import { readAssessment } from '../data-api/assessments.ts';
import { toAssessmentId, toClassId } from '../data-api/ids.ts';
import {
  answerGroup,
  findGroupsAsking,
  type GroupAsking,
  lookForAsking,
  okEveryGroup,
  readGroupsAsking,
} from '../data-api/groupsAsking.ts';
import { readStudents } from '../data-api/students.ts';
import { listed, nameOr } from '../features/work-groups/model/labels.ts';
import { esc } from '../shared/html.ts';

export const TeamPhone = (function () {
  'use strict';

  const PEOPLE =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18 14a6.5 6.5 0 0 1 3.5 6"></path></svg>';
  const CHECK =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg>';
  const CROSS =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18"></path><path d="M6 6l12 12"></path></svg>';
  const PENCIL =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"></path></svg>';
  const WARM_MS = 30000;
  let _warmed = 0;

  function on() {
    const BF = (window as any).BuildFlags; // any: without it this matches teacher/team-hooks.ts word for word (copiedHelpers)
    return !!(BF && BF.on('workTogether'));
  }

  function label(n: number) {
    return n + (n === 1 ? ' Group Asking' : ' Groups Asking');
  }

  function pillHtml(cid: string, aid: string) {
    const n = readGroupsAsking(toClassId(cid))[aid] ?? 0;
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

  function pill(cid: string, aid: string) {
    if (!on()) return '';
    if (Date.now() - _warmed > WARM_MS) {
      _warmed = Date.now();
      void lookForAsking(toClassId(cid)).then(() => changed(cid));
    }
    return pillHtml(cid, aid);
  }

  function changed(cid: string) {
    document.querySelectorAll('.m-tg-row[data-aid]').forEach(function (row) {
      const had = row.querySelector('.m-tg-team');
      const aid = row.getAttribute('data-aid') || '';
      const html = pillHtml(cid, aid);
      // The same count stays as it is: swapped under a finger, the tap on it would be lost.
      if (had && html && had.textContent === label(readGroupsAsking(toClassId(cid))[aid])) return;
      if (had) had.remove();
      const box = row.querySelector('.m-tg-counts');
      // html-safe: built by pillHtml
      if (html && box) box.insertAdjacentHTML('beforeend', html);
    });
  }

  /** A piece with groups asking for the teacher's OK. */
  type TeamPiece = { assessmentId: string; title: string; groups: readonly GroupAsking[] };

  /* ── The words of a group ──────────────────────────────────── */

  // The first letters of the first and last words of a name.
  function initialsOf(name: string) {
    const words = name.trim().split(/\s+/);
    return ((words[0] || '?').charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase();
  }

  // First names, three at most: "Tessa, Anisa, Marcus and 2 more".
  function shortNames(names: string[]) {
    const first = names.map(name => name.split(' ')[0]);
    if (first.length <= 3) return listed(first);
    return first.slice(0, 3).join(', ') + ' and ' + (first.length - 3) + ' more';
  }

  // "Asked 9:42", with no day: the phone's sheet is read at a glance.
  function askedText(iso: string) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return 'Asked';
    return 'Asked ' + (d.getHours() % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // "2 photos, writing so far". With nothing added, how large a big group is.
  function addedText(g: GroupAsking) {
    const bits: string[] = [];
    if (g.photos) bits.push(g.photos + (g.photos === 1 ? ' photo' : ' photos'));
    if (g.hasWriting) bits.push('writing');
    if (g.parts) bits.push(g.parts + (g.parts === 1 ? ' recorded part' : ' recorded parts'));
    if (bits.length) return bits.join(', ') + ' so far';
    return g.studentIds.length >= 5 ? g.studentIds.length + ' in the group' : 'No work added yet';
  }

  function groupHtml(cid: string, g: GroupAsking) {
    const students = readStudents(toClassId(cid), 'lastName');
    const names = g.studentIds.map(id => nameOr(students.find(st => st.id === id)?.name));
    const faces = names
      .slice(0, 3)
      .map((name, i) => '<span class="tt-face team-face-' + i + '">' + esc(initialsOf(name)) + '</span>')
      .join('');
    return (
      '<div class="m-team-group" data-team-id="' +
      esc(g.team) +
      '" data-team-asked="' +
      esc(g.askedAt) +
      '"><div class="m-team-who"><span class="team-faces">' +
      faces +
      '</span><span class="m-team-text"><span class="m-team-names">' +
      esc(shortNames(names)) +
      '</span><span class="m-team-note">' +
      esc(askedText(g.askedAt) + ' · ' + addedText(g)) +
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

  function sheetHtml(cid: string, piece: TeamPiece) {
    const n = piece.groups.length;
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
      piece.groups.map(g => groupHtml(cid, g)).join('') +
      '</div>'
    );
  }

  async function load(cid: string, aid: string): Promise<TeamPiece | null> {
    const groups = await findGroupsAsking(toClassId(cid), toAssessmentId(aid));
    const piece = readAssessment(toClassId(cid), toAssessmentId(aid));
    return piece && groups.length ? { assessmentId: aid, title: piece.title, groups: groups } : null;
  }

  /** Draws the sheet's content again from what is still asking; with none left the sheet goes.
   * */
  function redraw(cid: string, aid: string, markId?: string) {
    return load(cid, aid).then(function (piece) {
      changed(cid);
      const box = document.querySelector('#m-sheet-container .m-sheet-content');
      if (!piece || !box) return MComponents.dismissSheet();
      // html-safe: sheetHtml escapes every name and title
      box.innerHTML = sheetHtml(cid, piece);
      if (markId) {
        const row = box.querySelector('[data-team-id="' + markId + '"] .m-team-note');
        if (row) row.textContent = 'Changed · Check Again';
      }
    });
  }

  function open(cid: string, aid: string) {
    return load(cid, aid).then(function (piece) {
      if (!piece) return false;
      MComponents.presentSheet(sheetHtml(cid, piece));
      return true;
    });
  }

  function answer(btn: HTMLElement, cid: string, aid: string) {
    const kind = btn.getAttribute('data-team');
    const row = btn.closest('[data-team-id]') as HTMLElement | null;
    const id = row ? row.getAttribute('data-team-id') || '' : '';
    // The group as the teacher saw it: one that changed since is refused with `changed` and drawn again.
    const asked = row ? row.getAttribute('data-team-asked') || '' : '';
    if (kind === 'change') {
      if (window.TeamPhoneChange) TeamPhoneChange.open(cid, aid, id);
      return;
    }
    const classId = toClassId(cid);
    const piece = toAssessmentId(aid);
    const done =
      kind === 'okall'
        ? okEveryGroup(classId, piece)
        : answerGroup(classId, piece, { team: id, askedAt: asked }, kind === 'no' ? 'no' : 'ok');
    void done.then(answered => redraw(cid, aid, answered === 'changed' ? id : ''));
  }

  // Captured, so a tap on the pill does not also open the row it sits in.
  window.addEventListener(
    'click',
    function (e) {
      const el = (e.target &&
        (e.target as Element).closest('[data-team-act], .m-team-sheet [data-team]')) as HTMLElement | null;
      if (!el || !on()) return;
      e.stopPropagation();
      const sheet = el.closest('.m-team-sheet');
      if (sheet) return answer(el, sheet.getAttribute('data-cid') || '', sheet.getAttribute('data-aid') || '');
      void open(el.getAttribute('data-cid') || '', el.getAttribute('data-aid') || '');
    },
    true,
  );

  return { pill: pill, open: open, changed: changed, redraw: redraw };
})();

window.TeamPhone = TeamPhone; // bridge until the classic files that read it import it
