// @ts-check
/* markup-fingers.ts — fingers on the phone's Mark Up page: one draws with the tool chosen, two move the page and zoom it. */
import { MarkupDraw } from '../shared/markup-draw.ts';
import { MarkupSnap } from '../shared/markup-snap.ts';
import { add, change, hitTest } from './markup-marks.ts';
import { MarkUp, notesOf } from './markup-state.ts';
import { applyView, base, drawChrome, drawPage, drawStroke, ratioOf, toPage } from './markup-view.ts';

const PAGE_IMG = '#m-markup .m-markup-img'; // the page's picture, which a highlight snaps to
const TAP_SLOP = 10; // screen pixels a tap may move
const HIT = 16; // screen pixels the Eraser reaches
const MIN_SCALE = 1;
const MAX_SCALE = 5;

/** The Eraser's reach, as a fraction of the page's width as it is shown now. */
const reachOf = (s: MkState) => HIT / (base(s).w * s.view.s);
const middleOf = (a: MkPoint, b: MkPoint) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: MkPoint, b: MkPoint) => Math.hypot(a.x - b.x, a.y - b.y);

/* ── The tools ──────────────────────────────────────────────── */

function startTool(s: MkState, cx: number, cy: number) {
  const { tool } = s;
  if (tool === 'pen' || tool === 'highlight') {
    if (tool === 'highlight') MarkupSnap.warm(PAGE_IMG);
    const width = tool === 'pen' ? MarkupDraw.PEN_WIDTH : MarkupDraw.HIGHLIGHT_WIDTH;
    s.stroke = { type: tool, points: [toPage(s, cx, cy)], color: s.color, width };
  } else if (tool === 'eraser') {
    s.erasing = {};
    erase(s, s.erasing, cx, cy);
  }
}

// The Eraser's touch: the marks it reaches are hidden now and go on lift.
function erase(s: MkState, gone: Record<string, boolean>, cx: number, cy: number) {
  const more = hitTest(s.marks, toPage(s, cx, cy), reachOf(s), ratioOf(s)).filter(id => !gone[id]);
  more.forEach(id => (gone[id] = true));
  if (more.length) drawPage();
}

function endTool(s: MkState, cx: number, cy: number, moved: boolean) {
  const { stroke, erasing } = s;
  if (stroke) {
    s.stroke = null;
    MarkupSnap.settle(stroke, PAGE_IMG); // a highlight settles onto its line of writing
    add(s, stroke);
  } else if (erasing) {
    s.erasing = null;
    if (Object.keys(erasing).length) {
      change(
        s,
        s.marks.filter(m => !erasing[m.id as string]),
      );
      drawChrome();
    }
    drawPage();
  } else if (!moved) tap(s, toPage(s, cx, cy));
}

function tap(s: MkState, at: number[]) {
  const [x, y] = at;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  if (s.tool === 'tick') add(s, { type: 'tick', x, y, color: 'green' });
  else if (s.tool === 'cross') add(s, { type: 'cross', x, y, color: 'red' });
  else if (s.tool === 'note') {
    // A note already there opens to be changed; elsewhere a new one starts.
    const [on] = hitTest(notesOf(s), at, reachOf(s), ratioOf(s));
    s.editing = on ? { id: on } : { x, y };
    drawChrome();
    document.querySelector<HTMLElement>('#m-markup .m-markup-note-text')?.focus();
  }
}

/* ── The fingers ────────────────────────────────────────────── */

function onDown(e: PointerEvent) {
  const s = MarkUp.s;
  const at = e.target as HTMLElement;
  if (!s || !at.closest || !at.closest('.m-markup-stage') || s.editing) return;
  // The stage changed size since the page was laid out (the bar below it, the phone turned): lay it out again, so a
  // finger lands where it looks.
  const b = base(s);
  if (!s.laid || s.laid.w !== b.w || s.laid.h !== b.h || s.laid.ox !== b.ox || s.laid.oy !== b.oy) drawPage();
  s.held = b;
  if (at.setPointerCapture && e.pointerId != null) {
    try {
      at.setPointerCapture(e.pointerId);
    } catch (err) {
      /* a synthetic pointer cannot be captured */
    }
  }
  s.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
  const down = Object.values(s.ptrs);
  if (down.length === 1) {
    s.gesture = { kind: 'one', id: String(e.pointerId), x0: e.clientX, y0: e.clientY, moved: false };
    startTool(s, e.clientX, e.clientY);
  } else if (down.length === 2) {
    // A second finger: whatever the first was drawing is dropped, and the page moves.
    s.stroke = null;
    s.erasing = null;
    s.gesture = { kind: 'two', d0: apart(down[0], down[1]) || 1, m0: middleOf(down[0], down[1]), v0: { ...s.view } };
    drawPage();
  }
  e.preventDefault();
}

/** The page under two fingers: the point under their middle stays under it. */
function movePage(s: MkState, { d0, m0, v0 }: Extract<MkGesture, { kind: 'two' }>) {
  const [a, b] = Object.values(s.ptrs);
  if (!a || !b) return;
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (v0.s * apart(a, b)) / d0));
  const m = middleOf(a, b);
  const at = base(s);
  const px = (m0.x - at.left - at.ox - v0.x) / v0.s;
  const py = (m0.y - at.top - at.oy - v0.y) / v0.s;
  s.view = { s: scale, x: m.x - at.left - at.ox - px * scale, y: m.y - at.top - at.oy - py * scale };
  applyView(s);
}

function onMove(e: PointerEvent) {
  const s = MarkUp.s;
  if (!s || !s.ptrs[e.pointerId]) return;
  s.ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
  const g = s.gesture;
  if (!g) return;
  if (g.kind === 'two') return movePage(s, g);
  if (Math.abs(e.clientX - g.x0) + Math.abs(e.clientY - g.y0) > TAP_SLOP) g.moved = true;
  if (s.stroke) {
    const p = toPage(s, e.clientX, e.clientY);
    const last = s.stroke.points[s.stroke.points.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.002) return;
    s.stroke.points.push(p);
    // Every point is kept as it comes; the line is drawn once a frame.
    if (!s.frame) s.frame = requestAnimationFrame(drawStroke) || 0;
  } else if (s.erasing) erase(s, s.erasing, e.clientX, e.clientY);
}

/** No finger is down any more. */
function lifted(s: MkState) {
  s.gesture = null;
  s.held = null;
}

function onUp(e: PointerEvent) {
  const s = MarkUp.s;
  if (!s || !s.ptrs[e.pointerId]) return;
  delete s.ptrs[e.pointerId];
  if (Object.keys(s.ptrs).length) return; // a finger is still down
  const g = s.gesture;
  lifted(s);
  if (g?.kind === 'one') endTool(s, e.clientX, e.clientY, g.moved);
  else drawPage();
}

function onCancel(e: PointerEvent) {
  const s = MarkUp.s;
  if (!s) return;
  delete s.ptrs[e.pointerId];
  if (Object.keys(s.ptrs).length) return;
  lifted(s);
  s.stroke = null;
  s.erasing = null;
  drawPage();
}

export function followFingers(root: HTMLElement) {
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onCancel);
}
