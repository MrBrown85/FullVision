// @ts-check
/* assign-block-return.js — a rubric block's own Return on the Assignments page's class list (Colin, 2026-12-15:
   "if a button that says 'return' is below one rubric, the user expects it to only return that rubric to that
   group or student ... include an undo button there if the teacher changes their mind").

   In a class that returns grades When I Return Them, the line a block's Overall Comment is on ends with a place
   for Return, always there and always as wide, so nothing moves when the button comes or goes. Return shows while
   the block has a draft (the page's sweep, AssignReturns._refreshReturns, asks blockReturnShow) and from the first
   key typed in one of the block's boxes. A press returns that block only, to the students the grader dialog's
   Return returns for it, and not at once: the app's Undo toast shows for six seconds and the grades are sent when
   it closes without Undo. Nothing is sent if the page is closed before then. */
import { AssignGraderParts } from './assign-grader-parts.js';
import { LINE_ICONS } from '../shared/constants.js';
import { html, raw, setHtml } from '../shared/html.js';

const UNDO_MS = 6000;
/** The block whose Return waits on its Undo. @type {{ aid: string, sid: string } | null} */
let waiting = null;
/** AssignReturns, handed in as the list draws: it imports this file, so this file does not import it.
 * @type {typeof import('./assign-returns.js').AssignReturns} */
let Returns;
/** The page whose keys are listened to. @type {Document | undefined} */
let heard;
/** The place a click is on and where it was in the window, noted before the page hears the click.
 * @type {{ place: Element, top: number } | null} */
let seen = null;

/** The students a block's Return returns: the dialog's rule, read when it is needed.
 * @param {string} cid @param {FvAssessment} a @param {string} sid @returns {string[]} */
function idsOf(cid, a, sid) {
  return Returns._graderReturnIds(sid, AssignGraderParts._graderGroupView(cid, a, sid));
}

/** What a place says: 'wait' while its Return can still be undone, 'return' while the block has a draft (or a box
 * of it was typed in), else ''. @param {string} cid @param {string} aid @param {string} sid @param {string[]} ids
 * @param {boolean} typed */
function saysOf(cid, aid, sid, ids, typed) {
  if (waiting && waiting.aid === aid && waiting.sid === sid) return 'wait';
  return typed || GraderWork.draftsReturned(cid, aid, ids).length ? 'return' : '';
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
 * @param {typeof Returns} returns @param {string} cid @param {string} aid @param {FvStudent} st @param {string} field
 * @returns {string} */
export function blockEndHtml(returns, cid, aid, st, field) {
  Returns = returns;
  // html-safe: `field` is the list's own Overall Comment, built and escaped by _overallCommentFieldHtml
  const box = raw(field);
  const a = Returns._holdsGrades(cid) ? /** @type {FvAssessment | null} */ (_assessmentById(cid, aid)) : null;
  if (!a) return String(html`<div class="rsg-overall">${box}</div>`);
  if (heard !== document) {
    (heard = document).addEventListener('input', typed);
    document.addEventListener('click', clicked, true);
  }
  const group = AssignGraderParts._graderGroupView(cid, a, st.id);
  const ids = Returns._graderReturnIds(st.id, group);
  const name = group ? group.label : displayNameFirst(st);
  const says = saysOf(cid, aid, st.id, ids, false);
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
  const says = saysOf(cid, a.id, d.sid, d.sids.split(','), !!d.typed);
  if (d.says !== says) {
    d.says = says;
    setHtml(/** @type {Element} */ (/** @type {unknown} */ (el)), buttonView(says, a, d.sid, d.name));
  }
  return (el._returnsHtml = says);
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
  delete place.dataset.typed;
  // A criterion's comment open in the block was put away by this same click (teacher/crit-comment.js) and the rows
  // under it moved up: the page scrolls by as much, so the place is still under the pointer.
  const main = document.getElementById('main');
  if (main && seen && seen.place === place) main.scrollTop += place.getBoundingClientRect().top - seen.top;
  /** The toast closed: by Undo, which sends nothing, or without it. @param {boolean} sent */
  const closed = sent => {
    waiting = null;
    const ids = idsOf(cid, a, sid);
    if (sent && GraderWork.draftsReturned(cid, aid, ids).length) Grader.returnGrades(cid, aid, ids);
    Returns._returnsAfterEvent();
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
  Returns._returnsAfterEvent();
  return true;
}

/* The first key typed in one of a block's boxes shows its Return: a comment saves a moment after the last key, and
   the button is there before that. Which box, and whether it changed, is not kept. */
/** @param {Event} e */
function typed(e) {
  const box = /** @type {Element | null} */ (e.target);
  const block = box && box.closest ? box.closest('.rsg-student') : null;
  const place = block && /** @type {HTMLElement | null} */ (block.querySelector('.rsg-return'));
  if (!place || place.dataset.typed) return;
  place.dataset.typed = '1';
  Returns._returnsAfterEvent({ aid: place.dataset.returnSlotAid || '' });
}
/** @param {Event} e */
function clicked(e) {
  const at = /** @type {Element | null} */ (e.target);
  const place = at && at.closest ? at.closest('.rsg-return') : null;
  seen = place && place.getBoundingClientRect ? { place, top: place.getBoundingClientRect().top } : null;
}
