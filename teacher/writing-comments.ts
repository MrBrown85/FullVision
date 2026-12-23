// @ts-check
/* writing-comments.js — the teacher's comments pinned to passages of a student's writing, in the grader (Write
   Your Work, W6; the artboard "Pinned Comments on Student Writing", rows 1 to 4 and 7 to 9). Behind the build
   flag studentWriting.

   - Select words: a Comment button shows just above the end of their first line. Or press Comment on the floating
     bar with nothing selected: the sentence under the pointer lights up, and a click or tap pins to it.
   - The card opens level with the words, in a column beside the sheet. The column shows only while there are
     comments or one is being written; otherwise the sheet keeps its whole fit (GraderView reads data-col).
   - The card: its number, the field, From the Bank (the rubric's Comment Bank, most used first, which fills the
     field to edit), Comment, and ✕. Enter saves; Escape or ✕ closes; a card left empty goes.
   - Each comment's words are tinted and numbered (teacher/writing-marks.js). A click on a card or its words lights
     both; the lit card shows Edit, Delete and, for a comment not in the bank, Add to Bank.
   - Comments save as Mark Up's marks do: the whole list, with the rev last read and a key per save
     (saveWritingComments, shared/data-writing-comments.js), and Return gives them with the marks.
   Every word typed or read is escaped. */
import { BuildFlags } from '../shared/build-flags.ts';
import type { WritingDoc } from '../types/strict/L0-04';
import type { WritingCommentSub } from '../shared/data-writing-comments.ts';
import { RubricComments } from '../shared/rubric-comments.ts';

export interface WritingNote {
  id: string;
  start: number;
  end: number;
  text: string;
}
/** One submission's comments as the screen holds them. */
export interface WritingNoteState {
  comments: WritingNote[];
  rev: number;
  lit: string | null;
  editing: WritingNote | null;
  loaded: boolean;
}
/** A mounted writing sheet: a group can send two or more. */
export interface WritingMounted {
  box: HTMLElement & { _writingBody?: WritingDoc; _writingOn?: WritingMounted };
  cid: string;
  sub: WritingCommentSub;
  s: WritingNoteState;
  picking?: boolean;
}

export const WritingComments = (function () {
  'use strict';
  var V = window.WritingCommentsView;
  var Marks = window.WritingMarks;
  var COL = 248;
  var GAP = 16;
  var NEW = 'new'; // the id of a comment being written, until it is saved
  var subs: Record<string, WritingNoteState> = {}; // submission id → { comments, rev, lit, editing, ... }
  var on: WritingMounted | null = null; // the one taking comments (use): { box, cid, sub, s }

  function flagOn() {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on('studentWriting');
  }
  function stateOf(cid: string, sub: WritingCommentSub) {
    var id = String(sub.id);
    if (!subs[id]) subs[id] = { comments: [], rev: 0, lit: null, editing: null, loaded: false };
    return subs[id];
  }

  /* ── Mounting: WritingWork.fill draws the writing, then hands it here ─────── */

  function mount(
    box: WritingMounted['box'],
    cid: string,
    sub: WritingCommentSub,
    body: WritingMounted['box']['_writingBody'],
  ) {
    if (!flagOn() || !box) return;
    box._writingBody = body;
    var s = stateOf(cid, sub);
    const mine: WritingMounted = (box._writingOn = { box: box, cid: cid, sub: sub, s: s });
    if (!on || !on.box.isConnected) on = mine;
    redraw(mine);
    if (s.loaded) return;
    getWritingComments(cid, sub).then(function (row) {
      if (!row) return;
      s.loaded = true;
      s.comments = row.comments;
      s.rev = row.rev;
      redraw(mine);
    });
  }

  /** What happens in a writing's sheet, or on its cards, is that writing's: it takes the comments from here on.*/
  function use(e: Event) {
    const sheet = e.target instanceof Element && e.target.closest('.grader-work-sheet');
    const next = sheet && sheet.querySelector<WritingMounted['box']>('.grader-work-writing')?._writingOn;
    if (!on || !next || next === on) return;
    const picking = !!on.picking;
    pick(false);
    V.floatAt(on, null);
    on = next;
    pick(picking);
  }

  /** The writing's length, as the comments' offsets count it. */
  function chars() {
    return on
      ? window.WritingModel.charCount(on.box._writingBody as Parameters<typeof window.WritingModel.charCount>[0])
      : 0;
  }

  function redraw(m = on) {
    if (!m || !m.box.isConnected) return;
    const s = m.s;
    var shown = s.editing && s.editing.id === NEW ? s.comments.concat([s.editing]) : s.comments;
    Marks.draw(m.box, sorted(shown), s.editing ? s.editing.id : s.lit);
    const sheet = m.box.closest<HTMLElement>('.grader-work-sheet');
    var want = s.comments.length || s.editing ? String(COL + GAP) : '';
    if (sheet && (sheet.dataset.col || '') !== want) {
      if (want) sheet.dataset.col = want;
      else delete sheet.dataset.col;
      GraderView.relayout(m.box.closest('.grader-dialog'));
    }
    V.drawColumn(m, s, sorted(shown), bank(m));
    requestAnimationFrame(() => V.place(m));
  }

  function sorted(list: WritingNote[]) {
    return list.slice().sort(function (a, b) {
      return a.start - b.start || a.end - b.end || (a.id < b.id ? -1 : 1);
    });
  }

  /* ── Writing a comment ─────────────────────────────────────────── */

  /** A new comment on [start, end), its card open with the field focused. One half typed is saved first.*/
  function begin(at: { start: number; end: number }) {
    if (!on || !at) return;
    commit();
    var s = on.s;
    s.lit = null;
    s.editing = { id: NEW, start: at.start, end: at.end, text: '' };
    pick(false);
    clearSelection();
    redraw();
    V.focusField(on);
  }

  function edit(id: string) {
    var c =
      on &&
      on.s.comments.find(function (x: { id: string }) {
        return x.id === id;
      });
    if (!c) return;
    on!.s.editing = { id: c.id, start: c.start, end: c.end, text: c.text };
    redraw();
    V.focusField(on);
  }

  function close() {
    if (!on || !on.s.editing) return;
    on.s.editing = null;
    redraw();
  }

  /** The card's words saved: a new comment added, or one edited; an empty card goes. */
  function commit() {
    if (!on || !on.s.editing) return;
    var s = on.s;
    var text = String(V.fieldText(on) || '').trim();
    var e = s.editing;
    s.editing = null;
    if (!text) return redraw();
    var list = s.comments.filter(function (c: { id: string }) {
      return c.id !== e!.id;
    });
    var id = e!.id !== NEW ? e!.id : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    list.push({ id: id, start: e!.start, end: e!.end, text: text.slice(0, 1000) });
    s.lit = id;
    save(sorted(list));
  }

  function remove(id: string) {
    if (!on) return;
    var list = on.s.comments.filter(function (c: { id: string }) {
      return c.id !== id;
    });
    on.s.lit = null;
    save(list);
  }

  /** The whole list saved against the rev last read; shown at once, as Mark Up's marks are.*/
  function save(list: WritingNote[]) {
    if (!on) return;
    var mine = on;
    var s = on.s;
    var base = s.rev;
    s.comments = list;
    redraw();
    var key = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now().toString(36);
    saveWritingComments(mine.cid, mine.sub, list, base, key, chars()).then(function (res) {
      if (res.result === 'saved' || res.result === 'changed') {
        s.rev = res.rev!;
        // Another device saved first: its list, with the words written here (_writingBoth).
        if (res.comments) s.comments = res.comments;
      }
      redraw(mine);
    });
  }

  /* ── The Comment Bank ──────────────────────────────────────────── */

  /** The piece's rubric's comments for this student, most used first: [{ text, label }]. Empty with no rubric. */
  function bank(m: WritingMounted) {
    if (!window.RubricComments) return [];
    const a = _assessmentById(m.cid, m.sub.assessment_id!);
    const rubric = a && a.rubricId ? getRubricById(m.cid, a.rubricId) : null;
    if (!rubric) return [];
    const st = (getStudents(m.cid) || []).find((x: { id: string }) => x.id === m.sub.enrollment_id);
    var first = st ? displayNameFirst(st) : '';
    var out: { text: string; raw: string; label: string; n: number }[] = [];
    (rubric.criteria || []).forEach(function (c: FvCriterion) {
      var used = RubricComments.uses(m.cid, rubric!.id, c) || {};
      RubricComments.all(c).forEach(function (x: { text: string; level: number }) {
        out.push({
          text: RubricComments.fill(x.text, first),
          raw: x.text,
          label: scoreLevelText(x.level, 0) + ' · ' + c.name,
          n: used[x.level + '|' + x.text] || 0,
        });
      });
    });
    var overall = RubricComments.overallUses(m.cid, rubric.id) || {};
    (rubric.overallComments || []).forEach(function (t: string) {
      out.push({ text: RubricComments.fill(t, first), raw: t, label: 'Overall', n: overall[t] || 0 });
    });
    return out.sort(function (a, b) {
      return b.n - a.n;
    });
  }

  function addToBank(id: string) {
    if (!on) return;
    var c = on.s.comments.find(function (x: { id: string }) {
      return x.id === id;
    });
    var a = _assessmentById(on.cid, on.sub.assessment_id!);
    if (!c || !a || !a.rubricId) return;
    var st = (getStudents(on.cid) || []).find(function (x: { id: string }) {
      return x.id === on!.sub.enrollment_id;
    });
    RubricComments.addOverallComment(on.cid, a.rubricId, RubricComments.slot(c.text, st ? displayNameFirst(st) : ''));
    redraw();
  }

  /* ── Selecting, and Comment with nothing selected ──────────────── */

  function clearSelection() {
    var sel = document.getSelection();
    if (sel) sel.removeAllRanges();
  }

  /** The words selected in the writing, as offsets, or null. */
  function selected() {
    var sel = document.getSelection();
    if (!on || !sel || !sel.rangeCount) return null;
    return Marks.offsetsOf(on.box, sel.getRangeAt(0));
  }

  /** Comment on the floating bar: on, a click or tap on a sentence pins to it.*/
  function pick(yes: boolean) {
    if (!on) return;
    on.picking = yes;
    on.box.classList.toggle('is-picking', yes);
    V.hover(on, null);
    var btn = document.querySelector('#grader-overlay [data-wc="pick"]');
    if (btn) {
      btn.classList.toggle('is-on', yes);
      btn.setAttribute('aria-pressed', String(yes));
    }
  }

  /* ── Presses ───────────────────────────────────────────────────── */

  function onClick(e: MouseEvent) {
    if (!on || !flagOn()) return;
    var t = e.target as HTMLElement;
    var act = t.closest && t.closest('[data-wc]');
    var w = act ? act.getAttribute('data-wc') : '';
    if (w === 'pick') {
      var at = selected();
      return at ? begin(at) : pick(!on.picking);
    }
    if (w === 'float') return begin(selected()!);
    if (w === 'save') return commit();
    if (w === 'close') return close();
    if (w === 'bank') return V.toggleBank(on);
    if (w === 'bank-item') {
      V.fillFromBank(on, act!.getAttribute('data-text') || '');
      return keepTyped();
    }
    if (w === 'edit') return edit(act!.getAttribute('data-id') || '');
    if (w === 'delete') return remove(act!.getAttribute('data-id') || '');
    if (w === 'addbank') return addToBank(act!.getAttribute('data-id') || '');
    if (on.picking && on.box.contains(t)) {
      e.preventDefault();
      return begin(Marks.sentenceAt(on.box, e.clientX, e.clientY)!);
    }
    // A card or its words: both light up (again: neither).
    var card = t.closest && t.closest('.wc-card[data-id]');
    var mark = !card && on.box.contains(t) && t.closest('.wc-mark, .wc-num');
    var id = card
      ? card.getAttribute('data-id')
      : mark
        ? (mark.getAttribute('data-wc-ids') || mark.getAttribute('data-wc-id') || '').split(' ')[0]
        : '';
    var sel = document.getSelection();
    if (id && !on.s.editing && (!sel || sel.isCollapsed)) {
      on.s.lit = on.s.lit === id ? null : id;
      redraw();
    }
  }

  /** The words in the open card, kept as they are typed: they are there when the card is drawn again.*/
  function keepTyped() {
    if (on && on.s.editing) on.s.editing.text = V.fieldText(on);
  }

  function onKey(e: KeyboardEvent) {
    if (!on || !on.box.isConnected) return; // the writing is off screen: another student, or the Grader closed
    var field =
      e.target && (e.target as HTMLElement).classList && (e.target as HTMLElement).classList.contains('wc-field');
    if (field && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      return commit();
    }
    if (e.key === 'Escape' && (on.s.editing || on.picking)) {
      e.preventDefault();
      e.stopPropagation();
      if (on.s.editing) return close();
      return pick(false);
    }
  }

  // The Comment button by a selection, shown while words are selected in the writing.
  function onSelection() {
    if (!on || !on.box.isConnected || on.picking || on.s.editing) return V.floatAt(on, null);
    var sel = document.getSelection();
    var r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    V.floatAt(on, r && selected() ? r : null);
  }

  function onMove(e: MouseEvent) {
    if (on && on.picking) use(e);
    if (!on || !on.picking || !on.box.contains(e.target as Node)) return V.hover(on, null);
    V.hover(on, Marks.sentenceAt(on.box, e.clientX, e.clientY));
  }

  if (typeof document !== 'undefined') {
    ['pointerdown', 'focusin', 'keydown', 'input', 'click'].forEach(type => document.addEventListener(type, use, true));
    document.addEventListener('click', onClick);
    // A press on Comment keeps the words selected for it.
    document.addEventListener('mousedown', function (e) {
      var t = e.target as HTMLElement | null;
      if (t && t.closest && t.closest('[data-wc="pick"], [data-wc="float"]')) e.preventDefault();
    });
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('input', function (e) {
      if ((e.target as HTMLElement).classList.contains('wc-field')) keepTyped();
    });
    document.addEventListener('selectionchange', onSelection);
    document.addEventListener('mousemove', onMove);
  }

  return {
    mount: mount,
    pick: pick,
    COL: COL,
    GAP: GAP,
  };
})();

window.WritingComments = WritingComments; // bridge until the classic files that read it import it
