// @ts-check
/* work-wall.ts — the Work Wall on the phone: one assessment's work side by side over the Grade tab, a card per student,
   sorted by Name, To Grade First or Level and filtered by level, To Grade or Not In. A card, like Grade in This Order,
   hands the students shown, in the order shown, to the phone's grader (shell.ts). A teacher's own view, so grades not
   returned are on it. What is on it is the rules' (features/work-wall/model/wall.ts), and the drawing work-wall-view.ts's. */
import { readAssessment } from '../data-api/assessments.ts';
import { readClassDetails } from '../data-api/classDetails.ts';
import { type StudentId, toAssessmentId, toClassId } from '../data-api/ids.ts';
import { readHandedIn } from '../data-api/studentHandIns.ts';
import { lookAgain } from '../data-api/studentWork.ts';
import { holdPictures, type PagePlace, type Pictures } from '../data-api/workPictures.ts';
import { hasWorkWall } from '../data-api/workWall.ts';
import {
  firstWholeSort,
  readWholeWall,
  type WallChip,
  type WallShow,
  type WallSort,
  WALL_SORTS,
} from '../features/work-wall/model/wall.ts';
import { setHtml } from '../shared/html.ts';
import { cellOf } from './grade-shared.ts';
import { filterOf, sortOf, wallHtml } from './work-wall-view.ts';

/** Opens the grader on `ids`, in that order, at `sid`. */
type OnGrade = (sid: string, ids: string[]) => void;

interface OpenWall {
  readonly cid: string;
  readonly aid: string;
  sort: WallSort;
  show: WallShow;
  by: string;
  readonly overlay: HTMLElement;
  /** Kept until the wall closes, so a sort or a filter asks for nothing again. */
  readonly pics: Pictures;
  /** As last drawn: its markup, its filters, and the students in order. */
  drawn: string;
  chips: readonly WallChip[];
  shown: readonly StudentId[];
  readonly onGrade: OnGrade;
  readonly opener: Element | null;
}

let _wall: OpenWall | null = null;

const _focus = (el: Element | null | undefined) => (el as HTMLElement | null | undefined)?.focus?.();

/* ── Drawing ────────────────────────────────────────────────── */

function _viewOf({ cid, aid, sort, show, by }: OpenWall) {
  const [classId, id] = [toClassId(cid), toAssessmentId(aid)];
  const title = readAssessment(classId, id)?.title ?? '';
  const className = readClassDetails(classId)?.name ?? '';
  return { cid, aid, title, className, sort, show, by, wall: readWholeWall(classId, id, sort, show, by) };
}

/** Which of the wall's buttons this is, so the one with the focus is found again once the wall is drawn afresh. */
const _keyOf = (el: Element) => ['ww', 'sort', 'filter', 'sid'].map(name => el.getAttribute('data-' + name)).join('|');

/** The first page of the student's work that a picture is for. */
function _placeOf({ cid, aid }: OpenWall, img: Element): PagePlace | null {
  const cell = cellOf(cid, img.getAttribute('data-sid') ?? '', aid);
  const page = readHandedIn(cell.classId, cell.studentId, cell.assessmentId)?.pages[0];
  return page ? { cell, pageId: page.id } : null;
}

/** `isNew`: only when it would say something else than it does. */
function _draw(isNew = false) {
  const w = _wall;
  if (!w) return;
  if (!hasWorkWall(toClassId(w.cid), toAssessmentId(w.aid))) return close();
  const view = _viewOf(w);
  const drawing = wallHtml(view);
  if (isNew && String(drawing) === w.drawn) return;
  const focused = document.activeElement;
  const key = focused && w.overlay.contains(focused) ? _keyOf(focused) : '';
  const top = w.overlay.querySelector('.ww-scroll')?.scrollTop ?? 0;
  setHtml(w.overlay, drawing);
  w.drawn = String(drawing);
  w.chips = view.wall.chips;
  w.shown = view.wall.order;
  const scroller = w.overlay.querySelector('.ww-scroll');
  if (scroller) scroller.scrollTop = top;
  w.pics.show(w.overlay, toClassId(w.cid), img => (_wall === w ? _placeOf(w, img) : null));
  if (key) _focus([...w.overlay.querySelectorAll('[data-ww]')].find(el => _keyOf(el) === key));
}

/* ── Taps ───────────────────────────────────────────────────── */

function _onClick(e: Event) {
  const w = _wall;
  const button = (e.target as Element | null)?.closest?.<HTMLButtonElement>('button[data-ww]');
  if (!w || !button || button.disabled) return;
  const { ww, sort, filter, sid } = button.dataset;
  if (ww === 'close') return close();
  if (ww === 'sort') w.sort = WALL_SORTS.find(({ id }) => sortOf(id) === sort)?.id ?? w.sort;
  if (ww === 'filter') {
    // A second tap on the one that is on shows everyone again.
    const show = w.chips.find(chip => filterOf(chip) === filter)?.id ?? 'all';
    w.show = show === w.show ? 'all' : show;
  }
  if (ww === 'sort' || ww === 'filter') return _draw();
  const from = ww === 'open' ? sid : w.shown[0];
  if (from) w.onGrade(from, [...w.shown]);
}

function _onChoose(e: Event) {
  const choice = e.target as HTMLSelectElement | null;
  if (!_wall || choice?.getAttribute('data-ww') !== 'by') return;
  _wall.by = choice.value || '';
  _draw();
}

function _onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.confirm-overlay')) return;
  e.preventDefault();
  close();
}

/* ── Opening and closing ────────────────────────────────────── */

/** False when the piece has no work to show. */
function open(cid: string, aid: string, { onGrade }: { onGrade: OnGrade }) {
  const [classId, id] = [toClassId(cid), toAssessmentId(aid)];
  if (!hasWorkWall(classId, id)) return false;
  close(true);
  const overlay = document.createElement('div');
  overlay.id = 'work-wall-overlay';
  overlay.className = 'ww-overlay';
  document.body.appendChild(overlay);
  const wall: OpenWall = {
    cid,
    aid,
    sort: firstWholeSort(classId, id),
    show: 'all',
    by: '',
    overlay,
    pics: holdPictures(),
    drawn: '',
    chips: [],
    shown: [],
    onGrade,
    opener: document.activeElement,
  };
  _wall = wall;
  overlay.addEventListener('click', _onClick);
  overlay.addEventListener('change', _onChoose);
  document.addEventListener('keydown', _onKey);
  _draw();
  _focus(overlay.querySelector('.ww-back'));
  // What came in since the class was read.
  lookAgain(classId)
    .then(() => _wall === wall && _draw(true))
    .catch(reportError);
  return true;
}

/** `quiet`: the focus stays where it is. */
function close(quiet = false) {
  const w = _wall;
  if (!w) return;
  _wall = null;
  document.removeEventListener('keydown', _onKey);
  w.pics.letGo();
  w.overlay.remove();
  if (!quiet && w.opener?.isConnected) _focus(w.opener);
}

export const MWorkWall = { open, close, isOpen: () => !!_wall };
