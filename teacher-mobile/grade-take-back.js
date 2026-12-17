// @ts-check
/* grade-take-back.js — Take Back a returned grade on the phone (docs/plans/take-back-return-plan.md, section 3;
   Colin's answer 6: one student at a time). On a grading card whose student has the piece back, the bar under it
   says "Returned Nov 3" and offers Take Back. A press shows the toast with Undo for six seconds; the grade is taken
   back when it closes without Undo (shared/data-take-back.js). Group cards, a class that does not hold grades, and a
   piece with a revision open (its own Take Back is there) offer none. */
import { canTakeBack, takeBackReturn } from '../shared/data-take-back.js';
import { html } from '../shared/html.js';

const HOLD_MS = 6000;
/** The Take Back waiting on its Undo. @type {{ cid: string, aid: string, sid: string, timer: any } | null} */
let held = null;

/** The bar's Take Back for the one student on the card, or ''.
 * @param {string} cid @param {FvAssessment} a @param {{ st: FvStudent, view?: unknown }} unit
 * @param {object} area the bar's return area (an open revision has its own Take Back) @returns {string} */
export function phoneTakeBackHtml(cid, a, unit, area) {
  const sid = unit && unit.st && unit.st.id;
  if (
    !sid ||
    unit.view ||
    /** @type {{ revision?: unknown }} */ (area).revision ||
    (held && held.aid === a.id && held.sid === sid)
  )
    return '';
  if (!canTakeBack(cid, sid, a.id)) return '';
  return String(html`<button type="button" class="m-grade-revise-btn" data-m-take-back="${a.id}" data-sid="${sid}">
    Take Back
  </button>`);
}

/** @param {string} cid @param {string} aid */
function redraw(cid, aid) {
  const grade = /** @type {any} */ (window).MGrade;
  if (grade && grade.refreshSwiper) grade.refreshSwiper(cid, aid);
}

/** The held Take Back is made now (the next one, or its time is up). */
function flush() {
  const h = held;
  if (!h) return;
  held = null;
  clearTimeout(h.timer);
  takeBackReturn(h.cid, h.aid, [h.sid]);
  redraw(h.cid, h.aid);
}

/** @param {string} cid @param {string} aid @param {string} sid */
function pressed(cid, aid, sid) {
  flush();
  const h = { cid, aid, sid, timer: /** @type {any} */ (0) };
  h.timer = setTimeout(() => held === h && flush(), HOLD_MS);
  held = h;
  const st = /** @type {FvStudent[]} */ (getStudents(cid) || []).find(x => x.id === sid);
  const undo = () => {
    if (held !== h) return;
    held = null;
    clearTimeout(h.timer);
    redraw(cid, aid);
  };
  /** @type {any} */ (window).MComponents.showToast('Taking back from ' + (st ? displayNameFirst(st) : 'a student'), {
    onUndo: undo,
    duration: HOLD_MS,
    low: true,
  });
  redraw(cid, aid);
}

document.addEventListener('click', e => {
  const target = /** @type {Element | null} */ (e.target);
  const btn =
    target && target.closest ? /** @type {HTMLElement | null} */ (target.closest('[data-m-take-back]')) : null;
  const cid = btn && getActiveCourse();
  if (!btn || !cid || !btn.dataset.mTakeBack || !btn.dataset.sid) return;
  e.preventDefault();
  pressed(cid, btn.dataset.mTakeBack, btn.dataset.sid);
});
// Leaving the app makes a held Take Back, as a held Return is sent (teacher-mobile/grade-look.js).
window.addEventListener('pagehide', flush);
