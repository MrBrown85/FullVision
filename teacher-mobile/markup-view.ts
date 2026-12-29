// @ts-check
/* markup-view.ts — the phone's Mark Up screen, drawn: the bars, the page fitted to the room between them with the marks
   over it, the notes' words in a card above the tools, and where a finger on the screen is on the page. */
import { toAssessmentId, toClassId } from '../data-api/ids.ts';
import { readWhoSees } from '../data-api/pageMarks.ts';
import { holdPictures } from '../data-api/workPictures.ts';
import { html, raw, type SafeHtml, setHtml } from '../shared/html.ts';
import { MarkupDraw } from '../shared/markup-draw.ts';
import { cellOf } from './grade-shared.ts';
import { MARKUP_ICONS as ICONS } from './markup-icons.ts';
import { firstOf, MarkUp, MAX_NOTE, nameOf, pageShown, pagesOf } from './markup-state.ts';

export const TOOLS: Readonly<Record<string, string>> = {
  pen: 'Pen',
  highlight: 'Highlight',
  note: 'Note',
  tick: 'Tick',
  cross: 'Cross',
  eraser: 'Eraser',
};
/** The pen's and highlighter's colours, as the desktop's. */
export const COLORS: Readonly<Record<string, string>> = { red: 'Red', green: 'Green', blue: 'Blue' };

const part = (sel: string) => document.querySelector<HTMLElement>('#m-markup ' + sel);
/** A page's height over its width. */
export const ratioOf = ({ size }: MkState) => size.h / size.w;

/* ── Where a finger is on the page ──────────────────────────── */

/* The page's box on screen before the view moves it: fitted to the stage, centred. Measured once while fingers are down
   (kept in s.held), so a move does not make the browser lay the page out. */
export function base(s: MkState): MkBase {
  if (s.held) return s.held;
  const stage = part('.m-markup-stage');
  const r = stage ? stage.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
  let w = r.width || 340;
  let h = w * ratioOf(s);
  if (r.height && h > r.height) {
    h = r.height;
    w = h / ratioOf(s);
  }
  return { left: r.left, top: r.top, ox: ((r.width || w) - w) / 2, oy: ((r.height || h) - h) / 2, w, h };
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/** A point on screen as fractions of the page. */
export function toPage(s: MkState, cx: number, cy: number): number[] {
  const b = base(s);
  const v = s.view;
  return [round((cx - b.left - b.ox - v.x) / v.s / b.w), round((cy - b.top - b.oy - v.y) / v.s / b.h)];
}

/* ── The page ───────────────────────────────────────────────── */

export function applyView(s: MkState) {
  const layer = part('.m-markup-layer');
  const { x, y, s: scale } = s.view;
  if (layer) layer.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')';
}

/** Marks as the desktop and the student see them (the same SVG): a note is its numbered pin. Its words are in the white
    card above the tools, never on the page, where a note near the edge was cut off. */
const svgOf = (s: MkState, marks: MkMark[]) => raw(MarkupDraw.svgHtml({ v: 1, marks }, ratioOf(s)));

/** The line being drawn, on its own layer over the page's marks: once a frame, only this line is drawn again. */
export function drawStroke() {
  const s = MarkUp.s;
  if (!s) return;
  s.frame = 0;
  const box = part('.m-markup-marks');
  if (!box || !s.stroke) return;
  let live = box.querySelector('.m-markup-live');
  if (!live) {
    live = document.createElement('div');
    live.className = 'm-markup-live';
    box.appendChild(live);
  }
  setHtml(live, svgOf(s, [s.stroke]));
}

export function drawPage() {
  const s = MarkUp.s;
  const box = part('.m-markup-marks');
  const layer = part('.m-markup-layer');
  if (!box || !layer || !s) return;
  const b = base(s);
  s.laid = { w: b.w, h: b.h, ox: b.ox, oy: b.oy };
  layer.style.left = b.ox + 'px';
  layer.style.top = b.oy + 'px';
  layer.style.width = b.w + 'px';
  layer.style.height = b.h + 'px';
  const hidden = s.erasing || {};
  setHtml(
    box,
    svgOf(
      s,
      s.marks.filter(m => !hidden[m.id as string]),
    ),
  );
  if (s.stroke) drawStroke();
  applyView(s);
}

/* ── The bars ───────────────────────────────────────────────── */

/** Whether the student sees these marks, and when: a fact about the student's work, not a hint. */
function seesLine(s: MkState) {
  const sees = readWhoSees(toClassId(s.cid), toAssessmentId(s.aid));
  if (sees === 'never') return firstOf(s) + ' won’t see these marks.';
  if (sees === 'onReturn') return firstOf(s) + ' sees these when you return the work.';
  return firstOf(s) + ' sees these once you tap Done.';
}

/** The page's notes, each by its number, and who sees them and when (the board "Phone: Mark Up a Photo"). */
function notesHtml(s: MkState) {
  const list = MarkupDraw.notes({ v: 1, marks: s.marks }) as { n: number; text: string }[];
  const sees = html`<p class="m-markup-sees">${seesLine(s)}</p>`;
  if (!list.length) return sees;
  const notes = list.map(
    ({ n, text }) =>
      html`<li class="m-mk-note"><span class="m-mk-note-n" aria-hidden="true">${n}</span><span class="m-mk-note-text">${text}</span></li>`,
  );
  return html`<div class="m-markup-card"><ol class="m-markup-card-notes">${notes}</ol>${sees}</div>`;
}

/** Writing a note, in place of the tools. */
function noteHtml(s: MkState, id: string | undefined) {
  const was = (id && s.marks.find(m => m.id === id)?.text) || '';
  return html`<div class="m-markup-note-edit"><label class="m-markup-note-label" for="m-markup-note">Note</label><textarea id="m-markup-note" class="m-markup-note-text" rows="3" maxlength="${MAX_NOTE}">${was}</textarea><div class="m-markup-note-btns"><button type="button" class="m-markup-btn" data-mk="note-cancel">Cancel</button><button type="button" class="m-markup-btn is-main" data-mk="note-save">${id ? 'Save Note' : 'Add Note'}</button></div></div>`;
}

function turnHtml({ page }: MkState, n: number) {
  const none = html`<span></span>`;
  const back = html`<button type="button" class="m-markup-btn" data-mk="prev">‹ Page ${page}</button>`;
  const on = html`<button type="button" class="m-markup-btn" data-mk="next">Page ${page + 2} ›</button>`;
  return html`<div class="m-markup-pages">${page > 0 ? back : none}${page < n - 1 ? on : none}</div>`;
}

function toolsHtml(s: MkState): SafeHtml {
  const n = pagesOf(s).length;
  const tools = Object.entries(TOOLS).map(
    ([t, name]) =>
      html`<button type="button" class="m-markup-tool${s.tool === t ? ' is-on' : ''}" data-mk="tool" data-tool="${t}" aria-label="${name}" aria-pressed="${String(s.tool === t)}">${raw(ICONS[t])}</button>`,
  );
  const colors = Object.entries(COLORS).map(
    ([c, name]) =>
      html`<button type="button" class="m-markup-color m-markup-color-${c}${s.color === c ? ' is-on' : ''}" data-mk="color" data-color="${c}" aria-label="${name}" aria-pressed="${String(s.color === c)}"></button>`,
  );
  const said = s.msg ? html`<p class="m-markup-msg" role="status">${s.msg}</p>` : '';
  return html`${notesHtml(s)}${said}${n > 1 ? turnHtml(s, n) : ''}<div class="m-markup-tools" role="toolbar" aria-label="Mark Up tools">${tools}</div><div class="m-markup-foot"><span class="m-markup-colors" role="group" aria-label="Colour">${colors}</span></div>`;
}

export function drawChrome() {
  const s = MarkUp.s;
  const box = part('.m-markup-chrome');
  if (!box || !s) return;
  setHtml(box, s.editing ? noteHtml(s, s.editing.id) : toolsHtml(s));
  const undo = document.querySelector<HTMLButtonElement>('#m-markup [data-mk="undo"]');
  const redo = document.querySelector<HTMLButtonElement>('#m-markup [data-mk="redo"]');
  if (undo) undo.disabled = !s.undo.length;
  if (redo) redo.disabled = !s.redo.length;
}

/* ── The whole screen ───────────────────────────────────────── */

const pics = holdPictures(); // the page's picture, its small one while it comes

/** The page is laid out again whenever the stage changes size. */
let watching: ResizeObserver | null = null;
function watchStage(stage: Element | null) {
  if (watching) watching.disconnect();
  watching = null;
  if (!stage || typeof ResizeObserver !== 'function') return;
  watching = new ResizeObserver(() => {
    if (MarkUp.s) MarkUp.s.held = null;
    if (MarkUp.s && !MarkUp.s.gesture) drawPage();
  });
  watching.observe(stage);
}

export function drawAll() {
  const root = document.getElementById('m-markup');
  const s = MarkUp.s;
  if (!root || !s) return;
  const page = s.page + 1;
  setHtml(
    root,
    html`<div class="m-markup-top"><button type="button" class="m-markup-done" data-mk="done">Done</button><div class="m-markup-head"><div class="m-markup-title" id="m-markup-title">Mark Up</div><div class="m-markup-sub">${nameOf(s)} · Page ${page} of ${pagesOf(s).length}</div></div><button type="button" class="m-markup-icon" data-mk="undo" aria-label="Undo">${raw(ICONS.undo)}</button><button type="button" class="m-markup-icon" data-mk="redo" aria-label="Redo">${raw(ICONS.redo)}</button></div><div class="m-markup-stage"><div class="m-markup-layer"><img class="m-markup-img" data-work-pic data-work-which="page" data-work-first="thumb" alt="Page ${page} of ${firstOf(s)}’s work"><div class="m-markup-marks"></div></div></div><div class="m-markup-chrome"></div>`,
  );
  pics.show(root, toClassId(s.cid), () => {
    const now = MarkUp.s === s ? pageShown() : null;
    return now && { cell: cellOf(s.cid, s.sid, s.aid), pageId: now.id };
  });
  pics.sweep();
  // The bars first: the page is fitted to the room they leave.
  drawChrome();
  drawPage();
  watchStage(root.querySelector('.m-markup-stage'));
}

/** The screen goes, and its picture with it. */
export function takeDown() {
  pics.letGo();
  watchStage(null);
  document.querySelectorAll('#m-markup').forEach(el => el.remove());
}
