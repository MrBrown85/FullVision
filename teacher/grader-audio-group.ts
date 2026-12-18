// @ts-check
/* grader-audio-group.js — grading a recording by a group of any size (G4t; board 57). A recording with more
   than six parts or more than two people takes this layout in place of the talk-time dots and the part strip:
   a header line ("Part 4 of 11 · Interview, Part 1", who is in it, All 11 Parts), the waveform coloured by
   each part's first speaker, and under the card Who Spoke, one row a person in the group's order. The player,
   the transport and Comment at are A5's (teacher/grader-audio*.js); this file only draws the header, the list
   and Who Spoke, and follows the part that is playing. Grading a group stays AssignGraderParts': the line under
   the rubric and "Return 8" only get new words (`words`). Nobody is ranked or compared. */
import { esc } from '../shared/html.ts';

import type { AudioSession } from './grader-audio-model.ts';
export const GraderAudioGroup = (function () {
  'use strict';
  var H = window.GraderAudioHtml;
  var GM = window.GraderAudioGroupModel;
  var RM = window.RecordingModel;

  /** Whether the pane draws the group layout: set by graPaneHtml, read from the markup.*/
  function isOn(s: AudioSession) {
    return !!s && !!s.root && s.root.classList.contains('is-group');
  }

  function on(rec: Recording) {
    return !!rec && GM.isGroup(rec.parts, rec.members);
  }

  /**
   * The id whose colour a part's bars wear: its first speaker in the group layout, else who recorded it.
   **/
  function colourOf(s: AudioSession, part: RecPart | null) {
    return isOn(s) ? GM.colourId(part) : part && part.by;
  }

  function ic(d: string, size: number) {
    return H.graIcon(d, size || 14);
  }
  var LIST_ICON = '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h10"/>';

  /**
   * One row of All Parts.
   **/
  function rowHtml(row: ReturnType<typeof GM.partList>[number], solid: string) {
    return (
      '<button type="button" class="gra-ap' +
      (row.playing ? ' is-playing' : '') +
      '" data-gra="part" data-part="' +
      esc(row.id) +
      '"' +
      (row.playing ? ' aria-current="true"' : '') +
      '><span class="gra-ap-dot" style="background:' +
      esc(solid) +
      '"></span><span class="gra-ap-n">' +
      row.n +
      '</span><span class="gra-ap-name">' +
      esc(row.name) +
      '</span><span class="gra-ap-who">' +
      esc(row.who) +
      '</span><span class="gra-ap-len">' +
      esc(row.len) +
      '</span><span class="gra-ap-now">' +
      ic(H.I.play, 10) +
      '<span class="gra-sr">Playing</span></span></button>'
    );
  }

  /** The header line, who is speaking in the part, and All N Parts with its list (shut).*/
  function headHtml(rec: Recording) {
    var parts = rec.parts;
    var list = GM.partList(parts, rec.members, 0, RM.fmt, RM.partMs, RM.label);
    return (
      '<div class="gra-gh"><span class="gra-gh-title" data-gra-gtitle>' +
      esc(GM.headLine(parts[0], 0, parts.length)) +
      '</span><span class="gra-gh-who" data-gra-gwho>' +
      esc(GM.whoWords(parts[0], rec.members)) +
      '</span><span class="gra-grow"></span><button type="button" class="gra-gh-all" data-gra-group="parts" aria-expanded="false" aria-controls="gra-all">' +
      ic(LIST_ICON, 12) +
      esc('All ' + parts.length + ' Parts') +
      '</button><div class="gra-all" id="gra-all" role="group" aria-label="All Parts" hidden>' +
      list.map((r, i) => rowHtml(r, RM.colour(rec.members, GM.colourId(parts[i]), null).solid)).join('') +
      '</div></div>'
    );
  }

  function whoRowHtml(row: ReturnType<typeof GM.whoRows>[number], c: ReturnType<typeof RM.colour>) {
    var note = GM.whoNote(row);
    return (
      '<li class="gra-who-row' +
      (row.none ? ' is-none' : '') +
      '" data-who="' +
      esc(row.id) +
      '" style="--gra-soft:' +
      esc(c.soft) +
      '"><span class="gra-cell"><span class="gra-face" style="background:' +
      esc(c.solid) +
      '" aria-hidden="true">' +
      esc(row.initials) +
      '</span></span><span class="gra-cell gra-who-name" title="' +
      esc(row.name) +
      '">' +
      esc(row.name) +
      '</span><span class="gra-cell" aria-hidden="true"><span class="gra-who-bar"><span style="width:' +
      row.pct +
      '%;background:' +
      esc(c.solid) +
      '"></span></span></span><span class="gra-cell gra-who-note" data-base="' +
      esc(row.none ? '' : note) +
      '"><span class="gra-note-t" data-base="' +
      esc(note) +
      '">' +
      esc(note) +
      '</span></span></li>'
    );
  }

  /** Who Spoke: a row a member, in the group's order.*/
  function whoHtml(rec: Recording) {
    var rows = GM.whoRows(rec.parts, rec.members, RM.fmt, RM.talkTime);
    return (
      '<section class="gra-who" aria-label="Who Spoke"><h2 class="gra-who-h">Who Spoke</h2><ul class="gra-who-list">' +
      rows.map(r => whoRowHtml(r, RM.colour(rec.members, r.id, null))).join('') +
      '</ul></section>'
    );
  }

  function put(s: AudioSession, sel: string, text: string) {
    var el = s.root.querySelector(sel);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** The part that is playing changed (or playing started or stopped): the header, the list and the Speaking marks.
     @param at index of the part*/
  function playing(s: AudioSession, at: number, playing: boolean) {
    if (!isOn(s) || !s.parts[at]) return;
    put(s, '[data-gra-gtitle]', GM.headLine(s.parts[at], at, s.parts.length));
    put(s, '[data-gra-gwho]', GM.whoWords(s.parts[at], s.members));
    s.root.querySelectorAll('.gra-ap').forEach((el, i: number) => {
      el.classList.toggle('is-playing', i === at);
      if (i === at) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    var who = playing ? GM.speakingAt(s.parts, at) : [];
    s.root.querySelectorAll<HTMLElement>('.gra-who-row').forEach((el: HTMLElement) => {
      var now = who.indexOf(el.dataset.who as string) >= 0;
      el.classList.toggle('is-speaking', now);
      var note = el.querySelector<HTMLElement>('.gra-note-t')!;
      var words = note.dataset.base + (now ? ' · Speaking' : '');
      if (note.textContent !== words) note.textContent = words;
    });
  }

  /**
   * A few evenly spaced times under the waveform in place of a tick at every part. Null when not a group.
   **/
  function ticks(s: AudioSession, box: HTMLElement): number[] | null {
    if (!isOn(s)) return null;
    return GM.evenTicks(s.total, box.getBoundingClientRect().width || 600);
  }

  function setOpen(root: HTMLElement, open: boolean) {
    var all = root.querySelector('.gra-all') as HTMLElement | null;
    var btn = root.querySelector('[data-gra-group="parts"]');
    if (!all || !btn) return;
    all.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (!open) return;
    var now = all.querySelector('.is-playing') as HTMLElement | null;
    if (now) all.scrollTop = Math.max(0, now.offsetTop - all.clientHeight / 2);
  }

  function onClick(e: Event, root: HTMLElement) {
    var t = e.target as HTMLElement;
    if (!t || !t.closest) return;
    var all = root.querySelector('.gra-all') as HTMLElement | null;
    if (t.closest('[data-gra-group="parts"]')) return setOpen(root, !all || !!all.hidden);
    // A part chosen in the list plays from its start (A5's own click does that); the list closes.
    if (all && !all.hidden && (t.closest('.gra-ap') || !t.closest('.gra-gh'))) setOpen(root, false);
  }

  /**
   * Escape shuts the list and keeps the focus on its button; ↑ ↓ Home End move through it.
   **/
  function onKey(e: KeyboardEvent, root: HTMLElement) {
    var all = root.querySelector('.gra-all') as HTMLElement | null;
    if (!all || all.hidden) return;
    var rows = Array.prototype.slice.call(all.querySelectorAll('.gra-ap'));
    var at = rows.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(root, false);
      var btn = root.querySelector('[data-gra-group="parts"]') as HTMLElement | null;
      if (btn) btn.focus();
      return;
    }
    var to =
      e.key === 'ArrowDown'
        ? at + 1
        : e.key === 'ArrowUp'
          ? at - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? rows.length - 1
              : null;
    if (to == null) return;
    e.preventDefault();
    e.stopPropagation();
    var next = rows[Math.max(0, Math.min(rows.length - 1, to))];
    if (next) next.focus();
  }

  /** The pane drew: listen once on the card's header.*/
  function decorate(s: AudioSession) {
    if (!isOn(s)) return;
    var root = s.root as HTMLElement & { _ggBound?: boolean };
    if (root._ggBound) return;
    root._ggBound = true;
    root.addEventListener('click', (e: Event) => onClick(e, root));
    root.addEventListener('keydown', (e: KeyboardEvent) => onKey(e, root));
  }

  /* ── Grading a group of recordings: only the words around the controls ── */

  /**
   * The line under the rubric: "One grade for all 8." and who has not recorded.
   **/
  function hint(card: HTMLElement | null, rec: Recording, view: GraderGroupView) {
    var el = card && card.querySelector('.grader-members-hint');
    if (!el) return;
    var rows = GM.whoRows(rec.parts, rec.members, RM.fmt, RM.talkTime);
    var missing = GM.missingWords(rec.members, rows);
    // html-safe: both sentences go through esc
    el.innerHTML =
      '<strong>' +
      esc('One grade for all ' + view.members.length + '.') +
      '</strong>' +
      (missing ? ' ' + esc(missing) : '');
  }

  /**
   * The group's Return button says how many get the grade: "Return 8".
   **/
  function returnWords(box: HTMLElement | null, n: number) {
    var btn = box && box.querySelector('.grader-return-btn');
    if (!btn || n < 2) return;
    // The button may have its icon in front of the words already: change the words only.
    var text = Array.prototype.find.call(
      btn.childNodes,
      (c: Node) => c.nodeType === 3 && /^\s*Return\s*$/.test(c.nodeValue || ''),
    );
    if (text) text.nodeValue = 'Return ' + n;
  }

  /** The grader drew a group: when its work is a group's recording, the words under the rubric and on Return are new
      (who has not recorded; how many Return reaches). Nothing about how the group is graded changes.
     */
  function words(dialog: HTMLElement, cid: string, a: FvAssessment, sid: string, view: GraderGroupView) {
    var rec = window.GraderAudio && window.GraderAudio.recOf(cid, a.id, sid);
    if (!rec || !on(rec)) return;
    hint(dialog.querySelector('.grader-members'), rec, view);
    returnWords(dialog.querySelector('.grader-return'), view.linked.length);
  }

  return {
    on: on,
    isOn: isOn,
    colourOf: colourOf,
    headHtml: headHtml,
    whoHtml: whoHtml,
    playing: playing,
    ticks: ticks,
    decorate: decorate,
    words: words,
  };
})();

window.GraderAudioGroup = GraderAudioGroup; // bridge until the classic files that read it import it
