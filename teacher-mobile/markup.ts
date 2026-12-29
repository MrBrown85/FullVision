// @ts-check
/* markup.ts — Mark Up a photo on the phone (S9-F2; board "Phone: Mark Up a Photo").

   A full-screen view of one page of a student's work. The teacher draws on it with one finger and moves or zooms the
   page with two (markup-fingers.ts). Six tools: Pen, Highlight, Note, Tick, Cross and Eraser; red, green or blue for the
   Pen and Highlight; Undo and Redo; Done. The notes' words show in a card above the tools, each by its number on the page
   (markup-view.ts).

   Marks are data over the photo, never burned into it (DECISIONS, "Grades, photos and sign-in" 4): the page's picture is
   only shown, and the marks are the page's own (data-api/pageMarks.ts). They are saved only when the teacher leaves the
   page (Done, or another page), as the whole set, so a mark made and erased while the screen is open is never saved at
   all. In a class that holds grades the student is given the saved marks only at Return; in any other class each save
   gives them at once, as a grade is.

   In a signed-in class the piece's marks are read again from the server when the screen opens (_readPiece). The screen is
   one overlay over the app; it is not on the nav stack. */
import { toAssessmentId, toClassId } from '../data-api/ids.ts';
import { markOf } from '../data-api/markShapes.ts';
import { canMarkPage, loadMarks, openPage } from '../data-api/pageMarks.ts';
import { pieceAt, studentAt } from './grade-shared.ts';
import { takes } from './grade-work-in.ts';
import { followFingers } from './markup-fingers.ts';
import { hitTest, redo, saveNote, setColor, setTool, undo } from './markup-marks.ts';
import { drawn, MarkUp, pageShown, pagesOf } from './markup-state.ts';
import { drawAll, drawChrome, drawPage, takeDown } from './markup-view.ts';

const SMALL = 400; // px, the long side of a page's small picture (shared/photo-shrink.ts)

/* ── Opening and closing ────────────────────────────────────── */

/** Can this page be marked up here? The class takes work, this page is in, and marks are kept for it. */
function can(cid: string, aid: string, sid: string, page: number): boolean {
  if (!pieceAt(cid, aid) || !studentAt(cid, sid) || !takes(cid, { id: aid })) return false;
  const file = pagesOf({ cid, aid, sid })[page || 0];
  return !!file && canMarkPage(toClassId(cid), file.id);
}

function open(cid: string, aid: string, sid: string, at: number): boolean {
  const page = Math.max(0, Math.trunc(Number(at)) || 0);
  const file = can(cid, aid, sid, page) && pagesOf({ cid, aid, sid })[page];
  if (!file) return false;
  close();
  const s: MkState = {
    cid,
    aid,
    sid,
    page,
    opened: openPage(toClassId(cid), file.id),
    tool: 'pen',
    color: 'red',
    marks: [],
    undo: [],
    redo: [],
    dirty: false,
    busy: false,
    msg: '',
    editing: null, // a note being written: { id } of an existing one, or { x, y } for a new one
    view: { x: 0, y: 0, s: 1 },
    size: { w: 1000, h: 1294 }, // the page's own shape; the picture's, once it has loaded
    ptrs: {},
    gesture: null,
  };
  MarkUp.s = s;
  const root = document.createElement('div');
  root.id = 'm-markup';
  root.className = 'm-markup';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'm-markup-title');
  document.body.appendChild(root);
  root.addEventListener('click', _onClick);
  followFingers(root);
  root.addEventListener('load', _onLoad, true);
  document.addEventListener('keydown', _onKey);
  _loadPage();
  _readPiece(s);
  root.querySelector<HTMLElement>('.m-markup-done')?.focus();
  return true;
}

/* The piece's marks as the server has them now (another device may have marked a page). Drawn only while the same page is
   up and nothing has been drawn on it here; a save on stale marks is answered changed, which the screen already shows. */
async function _readPiece(s: MkState) {
  const { page } = s;
  const isRead = await loadMarks(toClassId(s.cid), toAssessmentId(s.aid)).catch(() => false);
  if (!isRead || MarkUp.s !== s || s.page !== page || s.dirty || s.undo.length || s.editing) return;
  const file = pageShown();
  if (!file) return;
  s.opened = openPage(toClassId(s.cid), file.id);
  const marks = drawn(s.opened.marks);
  if (JSON.stringify(marks) === JSON.stringify(s.marks)) return;
  s.marks = marks;
  drawPage();
  drawChrome();
}

function close() {
  MarkUp.seq++;
  const s = MarkUp.s;
  if (!s) return;
  takeDown();
  document.removeEventListener('keydown', _onKey);
  if (window.MGradePhotos) MGradePhotos.hydrate(document.body, s.cid); // the pages under it show the marks saved
  MarkUp.s = null;
}

/** The page's saved marks, read fresh, and the page drawn. */
function _loadPage() {
  const s = MarkUp.s;
  const file = pageShown();
  if (!s) return;
  MarkUp.seq++;
  if (!file || !studentAt(s.cid, s.sid) || !canMarkPage(toClassId(s.cid), file.id)) return close();
  s.opened = openPage(toClassId(s.cid), file.id);
  Object.assign(s, { marks: drawn(s.opened.marks), undo: [], redo: [], dirty: false, editing: null });
  s.view = { x: 0, y: 0, s: 1 };
  if (file.shape) s.size = { w: 1000, h: Math.round(1000 / file.shape) };
  drawAll();
}

/* A picture in: the page takes its shape (the small one's is the same), and is said to be shown once the whole page is. */
function _onLoad(e: Event) {
  const img = e.target as HTMLImageElement;
  const file = pageShown();
  const s = MarkUp.s;
  if (!s || !file || !img.classList.contains('m-markup-img') || !img.naturalWidth || !img.naturalHeight) return;
  s.size = { w: 1000, h: Math.round((1000 * img.naturalHeight) / img.naturalWidth) };
  drawPage();
  if (Math.max(img.naturalWidth, img.naturalHeight) > SMALL)
    (e.currentTarget as Element).setAttribute('data-page-shown', file.id);
}

/* ── Saving ─────────────────────────────────────────────────── */

/* The page's whole set, saved once, when the teacher leaves the page. Answers true when the screen may move on. */
async function _save(): Promise<boolean> {
  const s = MarkUp.s;
  if (!s || !s.dirty || !pageShown()) return true;
  const { seq } = MarkUp;
  s.busy = true;
  const { result, marks } = await s.opened.save(s.marks.flatMap(markOf));
  // The screen closed or moved on meanwhile: nothing here to change.
  if (MarkUp.s !== s || MarkUp.seq !== seq) return false;
  s.busy = false;
  if (result === 'saved') {
    s.dirty = false;
    return true;
  }
  s.msg = "These marks couldn't be saved. Try again.";
  if (result === 'changed') {
    // Another save came first: show what is there now, and stay.
    Object.assign(s, { marks: drawn(marks), undo: [], redo: [], dirty: false });
    s.msg = 'These marks were changed somewhere else. The newest are shown.';
  }
  drawAll();
  return false;
}

async function done(): Promise<boolean> {
  const s = MarkUp.s;
  if (!s || s.busy) return false;
  const ok = await _save();
  if (ok && MarkUp.s === s) close();
  return ok;
}

async function goPage(dir: number): Promise<boolean> {
  const s = MarkUp.s;
  if (!s || s.busy) return false;
  const to = s.page + dir;
  if (to < 0 || to >= pagesOf(s).length) return false;
  if (!(await _save()) || MarkUp.s !== s) return false;
  s.page = to;
  s.msg = '';
  _loadPage();
  return true;
}

/* ── Taps and keys ──────────────────────────────────────────── */

function _leaveNote(s: MkState) {
  s.editing = null;
  drawChrome();
}

function _onClick(e: MouseEvent) {
  const at = e.target as HTMLElement;
  const btn = at.closest && at.closest<HTMLButtonElement>('[data-mk]');
  const s = MarkUp.s;
  if (!btn || !s || btn.disabled) return;
  const { mk, tool = '', color = '' } = btn.dataset;
  if (mk === 'done') done();
  else if (mk === 'undo') undo();
  else if (mk === 'redo') redo();
  else if (mk === 'tool') setTool(tool);
  else if (mk === 'color') setColor(color);
  else if (mk === 'prev') goPage(-1);
  else if (mk === 'next') goPage(1);
  else if (mk === 'note-cancel') _leaveNote(s);
  else if (mk === 'note-save')
    saveNote(document.querySelector<HTMLTextAreaElement>('#m-markup .m-markup-note-text')?.value ?? '');
}

function _onKey(e: KeyboardEvent) {
  const s = MarkUp.s;
  if (!s || e.key !== 'Escape') return;
  e.preventDefault();
  if (s.editing) _leaveNote(s);
  else done();
}

const copyOf = <T>(value: T): T => structuredClone(value);

export const MMarkUp = {
  can,
  open,
  close,
  isOpen: () => !!MarkUp.s,
  view: () => (MarkUp.s ? copyOf(MarkUp.s.view) : null),
  done,
  goPage,
  undo,
  redo,
  setTool,
  setColor,
  hitTest,
  // For tests: the marks on screen now, not saved yet.
  marks: () => (MarkUp.s ? copyOf(MarkUp.s.marks) : null),
};

window.MMarkUp = MMarkUp; // bridge until the classic files that read it import it
