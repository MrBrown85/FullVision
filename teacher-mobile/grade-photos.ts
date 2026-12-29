// @ts-check
/* grade-photos.ts — the student's work on the phone, put together: MGradePhotos, which the other screens ask. What is in
   is grade-work-in.ts's, and how it is drawn grade-work-card.ts's; here are the pages' pictures with the marks over them,
   the strip pinned while a card scrolls, Full Screen, Unsubmit and the Grade tab's red count.

   Student work shows only in a class whose student page and Send Work are on, and only on a piece that takes it. Anywhere
   else every count is empty, every piece of HTML is '' and nothing here runs. */

import { readUnsubmit, unsubmit } from '../data-api/handIn.ts';
import { countSoon } from '../data-api/iconCount.ts';
import { toClassId } from '../data-api/ids.ts';
import { stored } from '../data-api/markShapes.ts';
import { readPageMarks } from '../data-api/pageMarks.ts';
import { holdPictures, type PagePlace } from '../data-api/workPictures.ts';
import { MarkupPaint } from '../shared/markup-paint.ts';
import { MGradeQuiz } from './grade-quiz.ts';
import { cellOf } from './grade-shared.ts';
import {
  canUnsubmit,
  cardHtml,
  lateChip,
  notInCard,
  paperLevels,
  pinHtml,
  studentListHtml,
} from './grade-work-card.ts';
import {
  classToGrade,
  notIn,
  on,
  sentLine,
  studentList,
  takes,
  toGrade,
  toGradeCount,
  work,
  workAt,
} from './grade-work-in.ts';

const MC = window.MComponents;

/* ── The pages' pictures ────────────────────────────────────── */

/* The strip on a card shows the whole page, as sharp as the page itself, and its small picture while the page is on its
   way; the pinned strip shows the small one. A picture is drawn only if the same student's work still has that page when
   it comes. One already held is shown again with nothing asked, so a card drawn again keeps its pictures. */
const _pics = holdPictures();

/** The page an <img data-fv-page> is for: of the work in the box it is drawn in. */
function _placeOf(cid: string, img: Element): PagePlace | null {
  const box = img.closest<HTMLElement>('.m-work, .m-work-pin, [data-work-box]');
  const { sid = '', aid = '' } = box?.dataset ?? {};
  const page = box && workAt(cid, sid, aid)?.sent?.pages[Number(img.getAttribute('data-fv-page'))];
  return page ? { cell: cellOf(cid, sid, aid), pageId: page.id } : null;
}

/** The teacher's marks over each whole page. */
function _paintMarks(root: Element, cid: string) {
  root.querySelectorAll<HTMLImageElement>('img[data-work-pic][data-work-which="page"]').forEach(img => {
    const place = _placeOf(cid, img);
    const marks = place ? readPageMarks(place.cell.classId, place.pageId).map(stored) : [];
    MarkupPaint.paint(img, { v: 1, marks });
  });
}

/* Pictures in `root`. On the grading screen's cards, only the card on screen and the one each side, so a swipe lands on
   a sharp card: the rest when the cards stop on them (wire). */
function hydrate(root: Element | null | undefined, cid: string) {
  if (!root || !on(cid)) return;
  const show = (part: Element) => _pics.show(part, toClassId(cid), img => _placeOf(cid, img));
  if (root.classList && root.classList.contains('m-swiper')) {
    const at = root.clientWidth ? Math.round(root.scrollLeft / root.clientWidth) : 0;
    [...root.children].slice(Math.max(0, at - 1), at + 2).forEach(show);
  } else show(root);
  _pics.sweep();
  _paintMarks(root, cid);
}

/* ── The card as it scrolls ─────────────────────────────────── */

/* While a card scrolls, the work's strip stays pinned at its top once the pages have gone past, and the page count
   follows the pages. */
function wire(swiper: HTMLElement | null | undefined, cid: string) {
  if (!swiper || !on(cid)) return;
  hydrate(swiper, cid);
  let settle = 0;
  const onScroll = (e: Event) => {
    const t = e.target as HTMLElement;
    // The cards stopped moving: fill the one on screen and its neighbours.
    if (t === swiper) {
      clearTimeout(settle);
      settle = window.setTimeout(() => hydrate(swiper, cid), 100);
    } else if (t && t.classList && t.classList.contains('m-work-scroller')) _syncCount(t);
    else if (t && t.classList && t.classList.contains('m-swiper-card')) _syncPin(t);
  };
  swiper.addEventListener('scroll', onScroll, { capture: true, passive: true });
}

function _syncPin(card: HTMLElement) {
  const pages = card.querySelector('.m-work-pages');
  const pin = card.querySelector('.m-work-pin');
  if (!pages || !pin) return;
  const past = pages.getBoundingClientRect().bottom < card.getBoundingClientRect().top + 8;
  if (pin.classList.contains('is-on') === past) return;
  pin.classList.toggle('is-on', past);
  pin.setAttribute('aria-hidden', past ? 'false' : 'true');
  const btn = pin.querySelector('button');
  if (btn) btn.tabIndex = past ? 0 : -1;
}

// The page count and Mark Up follow the page in view.
function _syncCount(scroller: HTMLElement) {
  const box = scroller.closest('.m-work');
  if (!box || !scroller.clientWidth) return;
  const i = Math.round(scroller.scrollLeft / scroller.clientWidth);
  const count = box.querySelector('.m-work-count');
  if (count) count.textContent = i + 1 + ' of ' + scroller.children.length;
  const mark = box.querySelector('.m-work-markup');
  if (mark) mark.setAttribute('data-page', String(i));
}

// The pinned strip's tap: back to the top of the card, to the pages.
function toTop(btn: Element | null | undefined) {
  const card = btn && btn.closest('.m-swiper-card');
  if (card) card.scrollTo({ top: 0, behavior: 'smooth' });
}

// Full Screen: the pages large, with the marks to score as you read (grade-reader.ts).
function openFull(cid: string, el: Element | null | undefined) {
  const box = el && el.closest<HTMLElement>('.m-work');
  if (!box || !window.MGradeReader) return;
  MGradeReader.open(cid, box.dataset.sid as string, box.dataset.aid as string);
}

/* ── Unsubmit and the red count ─────────────────────────────── */

/* Unsubmit on the card: the question, then the work goes and the card is drawn again with Add Work. The grade and
   comments stay. A sync failure shows only on the sync dot. */
function askUnsubmit(cid: string, aid: string, sid: string, from: Element | null | undefined) {
  const cell = cellOf(cid, sid, aid);
  const ask = readUnsubmit(cell.classId, cell.studentId, cell.assessmentId);
  if (!ask) return;
  const putBack = async () => {
    await unsubmit(cell);
    if (window.MGrade && MGrade.refreshSwiper) MGrade.refreshSwiper(cid, aid);
    syncTabBadge(cid);
  };
  MC.confirmSheet(ask.title, ask.message, 'Unsubmit', putBack, from as HTMLElement | null, 'Keep It');
}

/* The red count on the Grade tab's button: every piece of work waiting in the class. Hidden at 0, and in a class that
   takes no work. */
function syncTabBadge(cid: string) {
  countSoon(); // and the home-screen icon's, over every class
  const tab = document.querySelector('.m-tab-item[data-tab="grade"]');
  if (!tab) return;
  MGradeQuiz.load(cid); // signed in, the class's quizzes are read for the count
  const n = classToGrade(cid);
  let badge = tab.querySelector('.m-tab-badge');
  if (!n) {
    if (badge) badge.remove();
    tab.removeAttribute('aria-description');
    return;
  }
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'm-tab-badge';
    badge.setAttribute('aria-hidden', 'true');
    tab.appendChild(badge);
  }
  badge.textContent = n > 99 ? '99+' : String(n);
  tab.setAttribute('aria-description', n + ' to grade');
}

export const MGradePhotos = {
  on,
  takes,
  work,
  toGrade,
  toGradeCount,
  notIn,
  classToGrade,
  studentList,
  sentLine,
  lateChip,
  canUnsubmit,
  paperLevels,
  studentListHtml,
  syncTabBadge,
  releaseUnused: _pics.sweep,
  cardHtml,
  notInCard,
  pinHtml,
  hydrate,
  wire,
  toTop,
  openFull,
  askUnsubmit,
};

window.MGradePhotos = MGradePhotos; // bridge until the classic files that read it import it
