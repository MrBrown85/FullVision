// @ts-check
/* grade-work.ts — the grading screen moved to another piece of work in place. */

import { Grading, pieceAt } from './grade-shared.ts';
import { _saveTyped } from './grade-card-typed.ts';
import { renderSwiper } from './grade-screen.ts';
import { setupSwiper } from './grade-swiper.ts';

const MC = window.MComponents;

// All Caught Up's next piece: the grading screen in place, on the work waiting.
export function gradeNextPiece(aid: string) {
  const cid = Grading._swiperCid as string;
  const screen = document.getElementById('m-screen-grade-swiper');
  if (!screen || !pieceAt(cid, aid)) return;
  const tmp = document.createElement('div');
  // html-safe: renderSwiper escapes its text (see _renderStudentCard)
  tmp.innerHTML = renderSwiper(cid, aid, { only: 'tograde' });
  const next = tmp.firstElementChild as HTMLElement;
  next.classList.remove('m-screen-hidden');
  if (screen.hasAttribute('data-restore'))
    next.setAttribute('data-restore', JSON.stringify({ kind: 'swiper', aid: aid, only: 'tograde' }));
  (screen.parentNode as Node).replaceChild(next, screen);
  MGradePhotos.releaseUnused();
  setupSwiper(cid, aid);
}
/* One student's work: show another of their pieces in place (a tab, or
       Return and Next). What was typed is saved first; the screen keeps its
       place in the stack, and its restore entry names the new piece. */
export function showStudentPiece(cid: string, aid: string) {
  if (!Grading._student || Grading._student.cid !== cid || Grading._student.aids.indexOf(aid) === -1) return false;
  const screen = document.getElementById('m-screen-grade-swiper');
  if (!screen) return false;
  if (aid === Grading._swiperAid) return true;
  const sid = Grading._student.sid;
  _saveTyped(cid, sid);
  const desc = { kind: 'swiper', aid: aid, student: sid, aids: Grading._student.aids, kinds: Grading._student.kinds };
  const tmp = document.createElement('div');
  // html-safe: renderSwiper escapes its text (see _renderStudentCard)
  tmp.innerHTML = renderSwiper(cid, aid, {
    student: sid,
    aids: Grading._student.aids,
    kinds: Grading._student.kinds,
  });
  const next = tmp.firstElementChild as HTMLElement;
  next.classList.remove('m-screen-hidden');
  if (screen.hasAttribute('data-restore')) next.setAttribute('data-restore', JSON.stringify(desc));
  (screen.parentNode as Node).replaceChild(next, screen);
  MGradePhotos.releaseUnused();
  const navBar = next.querySelector('.m-nav-bar');
  if (navBar && MC.setupScrollTitle) MC.setupScrollTitle(next, navBar.id);
  setupSwiper(cid, aid);
  const tab = next.querySelector('.m-work-tab-on') as HTMLElement | null;
  if (tab) tab.focus({ preventScroll: true });
  return true;
}
