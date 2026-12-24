// @ts-check
/* grade-take-back.js — Take Back a returned grade on the phone (docs/decisions/2026-12-16-take-back-a-return.md;
   Colin's answer 6: one student at a time). On a grading card whose student has the piece back, the bar under it
   says "Returned Nov 3" and offers Take Back. A press shows the toast with Undo for six seconds; the grade is taken
   back when it closes without Undo (shared/data-take-back.js). Group cards, a class that does not hold grades, and a
   piece with a revision open (its own Take Back is there) offer none. */
import { canTakeBack, takeBackReturn } from '../shared/data-take-back.ts';
import { html } from '../shared/html.ts';

const HOLD_MS = 6000;
/** The Take Back waiting on its Undo, and its message.*/
let held: {
  cid: string;
  aid: string;
  sid: string;
  timer: ReturnType<typeof setTimeout>;
  message?: Element | null;
} | null = null;

/** The bar's Take Back for the one student on the card, or ''.
 *@param area the bar's return area (an open revision has its own Take Back)*/
export function phoneTakeBackHtml(
  cid: string,
  a: FvAssessment,
  unit: { st: FvStudent; view?: unknown },
  area: object,
): string {
  const sid = unit && unit.st && unit.st.id;
  if (!sid || unit.view || (area as { revision?: unknown }).revision || (held && held.aid === a.id && held.sid === sid))
    return '';
  if (!canTakeBack(cid, sid, a.id)) return '';
  return String(html`<button type="button" class="m-grade-revise-btn" data-m-take-back="${a.id}" data-sid="${sid}">
    Take Back
  </button>`);
}

function redraw(cid: string, aid: string) {
  const grade = window.MGrade;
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

/** The held Take Back is let go: nothing is taken back. */
function drop() {
  const h = held;
  if (!h) return;
  held = null;
  clearTimeout(h.timer);
  redraw(h.cid, h.aid);
}

/** `ids`, as a Return answers them, were just returned on `aid`: a Take Back held for one of them is let go, as its
 * Undo does, and its message goes, so the grade stays returned. One held for anyone else goes on. The desktop's is
 * returnKeeps (teacher/take-back-ui.ts), on its own wait. */
export function phoneReturnKeeps(aid: string, ids: unknown) {
  if (!held || held.aid !== aid || !Array.isArray(ids) || !ids.includes(held.sid)) return;
  // Another message may have taken its place on the screen: that one stays.
  if (held.message && held.message.isConnected) window.MComponents.hideToast();
  drop();
}

function pressed(cid: string, aid: string, sid: string) {
  flush();
  const h: NonNullable<typeof held> = { cid, aid, sid, timer: 0 };
  h.timer = setTimeout(() => held === h && flush(), HOLD_MS);
  held = h;
  const st = ((getStudents(cid) || []) as FvStudent[]).find(x => x.id === sid);
  window.MComponents.showToast('Taking back from ' + (st ? displayNameFirst(st) : 'a student'), {
    onUndo: () => held === h && drop(),
    duration: HOLD_MS,
    low: true,
  });
  h.message = document.querySelector('#m-toast .m-toast-item');
  redraw(cid, aid);
}

document.addEventListener('click', e => {
  const target = e.target as Element | null;
  const btn = target && target.closest ? (target.closest('[data-m-take-back]') as HTMLElement | null) : null;
  const cid = btn && getActiveCourse();
  if (!btn || !cid || !btn.dataset.mTakeBack || !btn.dataset.sid) return;
  e.preventDefault();
  pressed(cid, btn.dataset.mTakeBack, btn.dataset.sid);
});
// Leaving the app makes a held Take Back, as a held Return is sent (teacher-mobile/grade-look.js).
window.addEventListener('pagehide', flush);
