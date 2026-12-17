// @ts-check
/* take-back-ui.js — Take Back a returned grade, on every screen that offers it (docs/plans/take-back-return-plan.md,
   section 3; the data is shared/data-take-back.js).

   Take Back is rare, so it sits behind the ⋯ or ▾ each screen already has: the grader's Return & Next ▾ (or beside
   the Returned mark when there is nothing to return), the Assignments card's ⋯, the gradebook's cell and column
   menus. Each draws a button with data-take-back (the piece and the students); one listener here acts on any of
   them, so no screen's own click handler changes.

   One student: one press, then the app's Undo toast for six seconds ("Taking back from Jordan"); the grade is taken
   back when the toast closes without Undo, as the block Return does (teacher/assign-block-return.js). Undo takes back
   nothing. A group, or a whole piece, asks first, naming everyone, and takes back only on Take Back N. Offered only in
   a class that holds grades, never on DIBELS (takeBackOffered). */
import { takeBackIds, takeBackOffered, takeBackReturn } from '../shared/data-take-back.js';
import { LINE_ICONS } from '../shared/constants.js';
import { html, raw } from '../shared/html.js';

const UNDO_MS = 6000;
// The grader foot's ▾, which opens upward (teacher/grader-foot.js).
const CARET =
  '<svg class="grader-caret" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>';
/** The one student's Take Back waiting on its Undo. @type {{ aid: string, sid: string } | null} */
let waiting = null;

/** The students of `ids` who can be taken back on `aid`, none while one of them waits on its Undo.
 * @param {string} cid @param {string} aid @param {string[]} ids @returns {string[]} */
export function takeBackWho(cid, aid, ids) {
  if (!takeBackOffered(cid, aid)) return [];
  return takeBackIds(cid, aid, ids).filter(sid => !(waiting && waiting.aid === aid && waiting.sid === sid));
}

/** The attributes a menu's Take Back item carries: ids of ours only (a name is looked up when it is pressed).
 * @param {string} aid @param {string[]} ids */
function attrs(aid, ids) {
  return 'data-take-back="' + aid + '" data-sids="' + ids.join(',') + '"';
}

/** The grader's Take Back for the student or group on screen, or ''. Behind Return & Next's ▾ when there is a draft
 * to return (GraderFoot.arrange moves it there). With nothing to return it is behind the Returned mark, which becomes
 * a ▾ in its place: the foot keeps its one row (e2e/grader-overall-comment.spec.js). Not while a revision is open: its
 * own Take Back is there.
 * @param {string} cid @param {FvAssessment} a @param {string[]} ids @param {AssignReturnArea} area
 * @returns {string} */
export function graderTakeBackHtml(cid, a, ids, area) {
  if (area.revision || !takeBackWho(cid, a.id, ids).length) return '';
  if (area.kind !== 'returned')
    return String(html`<button type="button" class="grader-takeback-btn grader-return-take-back"
      data-take-back="${a.id}" data-sids="${ids.join(',')}">Take Back</button>`);
  const on = area.returnedAt ? formatShortDate(area.returnedAt) : '';
  // html-safe: fixed icons (shared/constants.js)
  const caret = raw(CARET);
  const icon = raw(LINE_ICONS.undo);
  return String(html`<span class="grader-returned-wrap"
    ><button type="button" class="grader-returned grader-returned-btn" data-grader-menu="returned"
      aria-haspopup="menu" aria-expanded="false">${on ? 'Returned ' + on : 'Returned'}${caret}</button
    ><div class="grader-menu grader-return-menu" role="menu" aria-label="Returned" hidden
      ><button type="button" class="grader-takeback-btn grader-return-take-back grader-menu-item" role="menuitem"
        data-take-back="${a.id}" data-sids="${ids.join(',')}"
        ><span class="grader-menu-tick grader-menu-ic" aria-hidden="true">${icon}</span>Take Back</button
      ></div
  ></span>`);
}

/** The Assignments card's ⋯ item for the whole piece, drawn by the card's own `item`; '' when nobody on it is
 * returned. It always asks first.
 * @param {string} cid @param {FvAssessment} a @param {(attrs: string, icon: string, label: string) => string} item */
export function cardTakeBackHtml(cid, a, item) {
  // Most cards have no returned row: the class's students are read only for a piece that has one.
  /** @type {Record<string, unknown> | undefined} */
  const rows = a.isDraft ? undefined : getGradeReturns(cid)[a.id];
  if (!rows || !takeBackOffered(cid, a.id)) return '';
  const ids = /** @type {FvStudent[]} */ (getStudents(cid) || []).map(s => s.id).filter(sid => rows[sid]);
  const who = takeBackWho(cid, a.id, ids);
  return who.length ? item(attrs(a.id, who) + ' data-ask="1"', LINE_ICONS.undo, 'Take Back Returned Work…') : '';
}

/** The gradebook's item: a cell's Take Back for one student, or the column's Take Back Returned Work…, which asks.
 * @param {string} cid @param {string} aid @param {string[]} ids @param {boolean} column @returns {string} */
export function gradebookTakeBackHtml(cid, aid, ids, column) {
  const who = takeBackWho(cid, aid, ids);
  if (!who.length) return '';
  // html-safe: a fixed icon (shared/constants.js)
  const icon = raw(LINE_ICONS.undo);
  return String(html`<div class="gb-ctx-item" data-take-back="${aid}" data-sids="${who.join(',')}"
    data-ask="${column ? '1' : '0'}">${icon}<span class="gb-ctx-label"
      >${column ? 'Take Back Returned Work…' : 'Take Back'}</span
    ></div>`);
}

/** A student's first name, as the toast and the question say it. @param {string} cid @param {string} sid */
function nameOf(cid, sid) {
  const st = /** @type {FvStudent[]} */ (getStudents(cid) || []).find(x => x.id === sid);
  return st ? displayNameFirst(st) : 'a student';
}

/** Everything that shows a grade's state is drawn again. */
function redraw() {
  const parts = /** @type {any} */ (window).AssignGraderParts;
  const g = /** @type {any} */ (window).pageState;
  if (g && g._grader && parts && typeof parts._refreshGraderChrome === 'function') parts._refreshGraderChrome();
  _invalidateAndRerender();
}

/** Take Back pressed: `ids` on `aid`. One student waits on Undo; more, or a whole piece (`ask`), ask first. True when
 * anything was offered.
 * @param {string} cid @param {string} aid @param {string[]} ids @param {boolean} [ask] */
export function takeBackPressed(cid, aid, ids, ask) {
  const who = takeBackWho(cid, aid, ids);
  if (!who.length) return false;
  if (who.length === 1 && !ask) {
    // Another Take Back or Return still waiting goes as its toast gives way to this one.
    dismissUndoToast();
    const sid = who[0];
    waiting = { aid, sid };
    /** @param {boolean} taken */
    const closed = taken => {
      waiting = null;
      if (taken) takeBackReturn(cid, aid, [sid]);
      redraw();
    };
    showUndoToast(
      'Taking back from ' + nameOf(cid, sid),
      () => closed(false),
      () => closed(true),
      UNDO_MS,
    );
    redraw();
    return true;
  }
  const n = who.length;
  showConfirm(
    'Take Back ' + n + ' Grades?',
    who.map(sid => nameOf(cid, sid)).join(', ') +
      ". They won't see these grades or feedback until you return them again.",
    'Take Back ' + n,
    'danger',
    () => {
      takeBackReturn(cid, aid, who);
      redraw();
    },
  );
  return true;
}

// One listener for every screen's Take Back button.
document.addEventListener('click', e => {
  const target = /** @type {Element | null} */ (e.target);
  const btn = target && target.closest ? /** @type {HTMLElement | null} */ (target.closest('[data-take-back]')) : null;
  if (!btn || btn.hasAttribute('disabled')) return;
  const cid = getActiveCourse();
  const d = btn.dataset;
  if (!cid || !d.takeBack) return;
  e.preventDefault();
  closeMenu(btn);
  takeBackPressed(cid, d.takeBack, (d.sids || '').split(',').filter(Boolean), d.ask === '1');
});

/** The menu the button is in closes, as its own items close it. @param {HTMLElement} btn */
function closeMenu(btn) {
  const gb = btn.closest('.gb-ctx-menu');
  if (gb) return gb.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const menu = /** @type {HTMLElement | null} */ (btn.closest('.assess-menu'));
  if (!menu) return;
  menu.hidden = true;
  const toggle = menu.previousElementSibling;
  if (toggle && toggle.hasAttribute('aria-expanded')) toggle.setAttribute('aria-expanded', 'false');
}
