// @ts-check
/* grade-take-back.js — Take Back a returned grade on the phone (docs/decisions/2026-12-16-take-back-a-return.md;
   Colin's answer 6: one student at a time). On a grading card whose student has the piece back, the bar under it
   says "Returned Nov 3" and offers Take Back. A press shows the toast with Undo for six seconds; the grade is taken
   back when it closes without Undo (shared/data-take-back.js). Group cards, a class that does not hold grades, and a
   piece with a revision open (its own Take Back is there) offer none. */
import { onChange } from '../data-api/changes.ts';
import { toAssessmentId, toClassId, toStudentId } from '../data-api/ids.ts';
import { isTakingBack, keepReturned, readReturnState, TO_UNDO, takeBackSoon } from '../data-api/returns.ts';
import { html } from '../shared/html.ts';
import { firstNameOf, Grading, studentAt } from './grade-shared.ts';

/** The Take Back whose message is up, waiting on its Undo. */
let held: { cid: string; aid: string; sid: string; message: Element | null } | null = null;

/** The bar's Take Back for the one student on the card, or ''.*/
export function phoneTakeBackHtml(cid: string, a: { id: string }, unit: PhoneGradeUnit): string {
  const sid = unit.st.id;
  const offered = !unit.view && readReturnState(toClassId(cid), sid, toAssessmentId(a.id))?.canTakeBack;
  if (!offered) return '';
  return String(html`<button type="button" class="m-grade-revise-btn" data-m-take-back="${a.id}" data-sid="${sid}">
    Take Back
  </button>`);
}

function redraw(cid: string, aid: string) {
  const grade = window.MGrade;
  if (grade && grade.refreshSwiper) grade.refreshSwiper(cid, aid);
}
const isWaiting = ({ cid, aid, sid }: NonNullable<typeof held>) =>
  isTakingBack(toClassId(cid), toAssessmentId(aid), toStudentId(sid));

/** Taken back now (its time is up, or the next one came), or let go: the card is drawn again. */
function settle() {
  const h = held;
  if (!h || isWaiting(h)) return;
  held = null;
  // Another message may have taken its place on the screen: that one stays.
  if (h.message && h.message.isConnected) window.MComponents.hideToast();
  redraw(h.cid, h.aid);
}
onChange(settle);

/** `ids`, as a Return answers them, were just returned on `aid`: a Take Back held for one of them is let go, as its
 * Undo does, and its message goes, so the grade stays returned. One held for anyone else goes on. */
export function phoneReturnKeeps(aid: string, ids: unknown) {
  if (!held || held.aid !== aid || !Array.isArray(ids) || !ids.includes(held.sid)) return;
  keepReturned();
  settle();
}

function pressed(cid: string, aid: string, sid: string) {
  takeBackSoon(toClassId(cid), toAssessmentId(aid), toStudentId(sid));
  const h: NonNullable<typeof held> = { cid, aid, sid, message: null };
  held = h;
  window.MComponents.showToast('Taking back from ' + (firstNameOf(studentAt(cid, sid)) || 'a student'), {
    onUndo: () => held === h && isWaiting(h) && keepReturned(),
    duration: TO_UNDO,
    low: true,
  });
  h.message = document.querySelector('#m-toast .m-toast-item');
  redraw(cid, aid);
}

document.addEventListener('click', e => {
  const target = e.target as Element | null;
  const btn = target && target.closest ? (target.closest('[data-m-take-back]') as HTMLElement | null) : null;
  const cid = btn && Grading._swiperCid;
  if (!btn || !cid || !btn.dataset.mTakeBack || !btn.dataset.sid) return;
  e.preventDefault();
  pressed(cid, btn.dataset.mTakeBack, btn.dataset.sid);
});
