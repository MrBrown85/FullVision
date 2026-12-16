// @ts-check
/* assign-block-return.js — a rubric block's own Return on the Assignments page's class list (Colin, 2026-12-15:
   "if a button that says 'return' is below one rubric, the user expects it to only return that rubric to that
   group or student ... include an undo button there if the teacher changes their mind").

   In a class that returns grades When I Return Them, the line a block's Overall Comment is on ends with a place
   for Return, always there and always as wide, so nothing moves when the button comes or goes. Return shows while
   the block has a draft (the page's sweep, AssignAssignReturns._refreshReturns, asks blockReturnShow): at once on a level
   or a tick, and when a comment saves. A press returns that block only, to the students the grader dialog's Return
   returns for it, and not at once: the app's Undo toast shows for six seconds and the grades are sent when it
   closes without Undo. Nothing is sent if the tab is closed before then.

   AssignReturns and AssignGraderParts are read through their bridges, not imported: an import here would run them
   (and the grader's files they import) before the recording files they wait on. */
import { LINE_ICONS } from '../shared/constants.js';
import { html, raw, setHtml } from '../shared/html.js';

const UNDO_MS = 6000;
/** The block whose Return waits on its Undo. @type {{ aid: string, sid: string } | null} */
let waiting = null;

/** The students a block's Return returns: the dialog's rule, read when it is needed.
 * @param {string} cid @param {FvAssessment} a @param {string} sid @returns {string[]} */
function idsOf(cid, a, sid) {
  return AssignReturns._graderReturnIds(sid, AssignGraderParts._graderGroupView(cid, a, sid));
}

/** What a place says: 'wait' while its Return can still be undone, 'return' while the block has a draft, else ''.
 * @param {string} cid @param {string} aid @param {string} sid @param {string[]} ids */
function saysOf(cid, aid, sid, ids) {
  if (waiting && waiting.aid === aid && waiting.sid === sid) return 'wait';
  return GraderWork.draftsReturned(cid, aid, ids).length ? 'return' : '';
}

/** The button for what a place says; nothing for ''.
 * @param {string} says @param {FvAssessment} a @param {string} sid @param {string} name */
function buttonView(says, a, sid, name) {
  if (!says) return html``;
  // html-safe: a fixed icon (shared/constants.js)
  const icon = raw(LINE_ICONS.send);
  const label = 'Return, ' + name + ', ' + (a.title || 'Assessment');
  const wait = says === 'wait';
  return html`<button type="button" class="rsg-return-btn" data-action="returnOne" data-aid="${a.id}" data-sid="${sid}"
    aria-label="${label}" ${wait ? 'disabled' : ''}>${icon}${wait ? 'Returning…' : 'Return'}</button>`;
}

/** The line a block's Overall Comment `field` is on, ending with the place for the block's Return. In a class that
 * holds no grades the line is exactly what it was.
 * @param {string} cid @param {string} aid @param {FvStudent} st @param {string} field @returns {string} */
export function blockEndHtml(cid, aid, st, field) {
  // html-safe: `field` is the list's own Overall Comment, built and escaped by _overallCommentFieldHtml
  const box = raw(field);
  const a = AssignReturns._holdsGrades(cid) ? /** @type {FvAssessment | null} */ (_assessmentById(cid, aid)) : null;
  if (!a) return String(html`<div class="rsg-overall">${box}</div>`);
  const group = AssignGraderParts._graderGroupView(cid, a, st.id);
  const ids = AssignReturns._graderReturnIds(st.id, group);
  const name = group ? group.label : displayNameFirst(st);
  const says = saysOf(cid, aid, st.id, ids);
  const place = html`<div class="rsg-return" tabindex="-1" data-return-slot-aid="${aid}" data-sid="${st.id}"
    data-sids="${ids.join(',')}" data-name="${name}" data-says="${says}">${buttonView(says, a, st.id, name)}</div>`;
  return String(html`<div class="rsg-overall has-return"><div class="rsg-overall-box">${box}</div>${place}</div>`);
}

/** For the page's sweep of its return places: brings a block's place up to date, keeping the very button while what
 * it says is the same, and answers what the sweep then finds already drawn. Null for the card's own place.
 * @param {AssignReturnEl} el @param {string} cid @param {FvAssessment} a @returns {string | null} */
export function blockReturnShow(el, cid, a) {
  if (!el.classList.contains('rsg-return')) return null;
  const d = el.dataset;
  const says = saysOf(cid, a.id, d.sid, d.sids.split(','));
  if (d.says !== says) {
    d.says = says;
    setHtml(/** @type {Element} */ (/** @type {unknown} */ (el)), buttonView(says, a, d.sid, d.name));
  }
  return (el._returnsHtml = says);
}

/** A Return on the page or in the dialog, through here so the Undo of an earlier change ends with it. 45 typed on a
 * 10-point piece is saved as 20 with a toast and Undo; returned with the toast still up, Undo then cleared the score
 * and made the grade a draft again while the student kept the 20 (the review of #2730, Dec 15 2026). An Undo cannot
 * take a Return back, so the toast closes first, as it does when its time is up.
 * @param {string} cid @param {string} aid @param {string | string[]} ids */
export function returnEndsUndo(cid, aid, ids) {
  if (typeof dismissUndoToast === 'function') dismissUndoToast();
  return Grader.returnGrades(cid, aid, ids);
}

/** A press on Return. True when `button` is a block's, so the page's own Return under one student does nothing.
 * @param {string} cid @param {string} aid @param {string} sid @param {HTMLElement | null} button @returns {boolean} */
export function blockReturnPressed(cid, aid, sid, button) {
  const place = button && /** @type {HTMLElement | null} */ (button.closest('.rsg-return'));
  if (!place) return false;
  const a = /** @type {FvAssessment | null} */ (_assessmentById(cid, aid));
  if (!a || (waiting && waiting.aid === aid && waiting.sid === sid)) return true;
  // A box of the block still in use is left first, so its own save runs before the drafts are counted.
  const block = place.closest('.rsg-student');
  const active = /** @type {HTMLElement | null} */ (document.activeElement);
  if (active && active !== button && block && block.contains(active)) active.blur();
  /** The toast closed: by Undo, which sends nothing, or without it. @param {boolean} sent */
  const closed = sent => {
    waiting = null;
    const ids = idsOf(cid, a, sid);
    if (!sent || !GraderWork.draftsReturned(cid, aid, ids).length) return AssignReturns._returnsAfterEvent();
    Grader.returnGrades(cid, aid, ids);
    // As the page's other Returns: with To Return pressed, a card with nothing left to return leaves the list. Not
    // when the six seconds pass on another page.
    if (document.getElementById('ac-' + aid)) AssignReturns._afterPageReturn();
  };
  if (GraderWork.draftsReturned(cid, aid, idsOf(cid, a, sid)).length) {
    // Another block's Return still waiting is sent as its toast gives way to this one.
    showUndoToast(
      'Returning to ' + place.dataset.name,
      () => closed(false),
      () => closed(true),
      UNDO_MS,
    );
    waiting = { aid, sid };
    // The button is about to go: its place keeps the keys, where the teacher is.
    place.focus({ preventScroll: true });
  }
  AssignReturns._returnsAfterEvent();
  return true;
}
