/* markup-snap.ts — the highlighter settles onto the line of writing it was drawn over (Colin, Dec 19).
 *
 * A teacher drags the highlighter roughly along a line of a photographed page; when the stroke is let go, it is
 * straightened onto that line: as tall as the writing, from the first word the stroke touched to the last, following
 * the line's tilt. The page is never read as text. The ink on it is found instead (dark against the paper around it),
 * so it works on handwriting, on any page however it was handed in, and in Demo Mode, with nothing on the server.
 *
 * A stroke that is not along one line (a circle, a slant across two lines, a mark over a drawing) stays as drawn;
 * so does any stroke while the page's picture cannot be read yet. Undo takes a snapped stroke back like any other.
 *
 *   MarkupSnap.warm(img)            start reading the page's ink, for the stroke to come (an img or its selector)
 *   MarkupSnap.settle(line, img)    the stroke snapped to its line, when there is one (changes line in place)
 *   MarkupSnap.inkOf(pixels, w, h)  the ink in an RGBA picture (for tests)
 *   MarkupSnap.snap(points, ink)    the snapped points and width, or null (for tests)
 */

/** Where a page has ink: 1 for ink, 0 for paper, w × h. */
export type MkInk = { w: number; h: number; dark: Uint8Array };

/** The ink seen along a (the stroke's direction) and across c: a page turned on its side is read crosswise. */
type View = { along: number; across: number; unit: number; at: (a: number, c: number) => number };

/** A stroke as the snap sees it: its extent along the line, and where it runs across. */
type Swipe = { a0: number; a1: number; mid: number };

// The page is read at this long side: enough for a line of writing, quick to read.
const SIDE = 900;
// Ink is this much darker than the paper around it (0 to 255), in patches this many pixels square.
const CONTRAST = 45;
const TILE = 24;

const kept = new Map<string, MkInk | null>();
const reading = new Map<string, Promise<void>>();

/** Each patch's average grey. */
function patches(grey: Float32Array, w: number, h: number) {
  const tw = Math.ceil(w / TILE);
  const th = Math.ceil(h / TILE);
  const mean = new Float32Array(tw * th);
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++) {
      let sum = 0;
      let n = 0;
      for (let y = ty * TILE; y < Math.min(h, (ty + 1) * TILE); y++)
        for (let x = tx * TILE; x < Math.min(w, (tx + 1) * TILE); x++) {
          sum += grey[y * w + x];
          n++;
        }
      mean[ty * tw + tx] = n ? sum / n : 255;
    }
  return { tw, th, mean };
}

/** Ink in an RGBA picture: darker than the paper of its own patch of page, so shade and a dim corner are paper. */
function inkOf(px: Uint8ClampedArray | Uint8Array, w: number, h: number): MkInk {
  const grey = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) grey[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
  const { tw, th, mean } = patches(grey, w, h);
  // The paper of each patch: the lightest of it and its neighbours, so a patch full of writing still finds its paper.
  const paper = new Float32Array(tw * th);
  for (let ty = 0; ty < th; ty++)
    for (let tx = 0; tx < tw; tx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = tx + dx;
          const ny = ty + dy;
          if (nx >= 0 && ny >= 0 && nx < tw && ny < th)
            paper[ty * tw + tx] = Math.max(paper[ty * tw + tx], mean[ny * tw + nx]);
        }
  const dark = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      dark[y * w + x] = grey[y * w + x] < paper[Math.floor(y / TILE) * tw + Math.floor(x / TILE)] - CONTRAST ? 1 : 0;
  return { w, h, dark };
}

function view(ink: MkInk, sideways: boolean): View {
  return sideways
    ? { along: ink.h, across: ink.w, unit: ink.h, at: (a, c) => ink.dark[a * ink.w + c] }
    : { along: ink.w, across: ink.h, unit: ink.w, at: (a, c) => ink.dark[c * ink.w + a] };
}

/** Runs of true in a list of flags, a gap no wider than `bridge` joined. */
function runs(flags: boolean[], bridge: number): number[][] {
  const out: number[][] = [];
  let start = -1;
  let last = -1;
  flags.forEach((on, i) => {
    if (!on) return;
    if (start < 0 || i - last > bridge) {
      if (start >= 0) out.push([start, last]);
      start = i;
    }
    last = i;
  });
  if (start >= 0) out.push([start, last]);
  return out;
}

/** The line of writing under the stroke: the band of rows with ink, nearest the stroke. */
function lineUnder(seen: View, s: Swipe): number[] | undefined {
  const reach = Math.round(0.045 * seen.unit);
  const c0 = Math.max(0, Math.round(s.mid - reach));
  const c1 = Math.min(seen.across - 1, Math.round(s.mid + reach));
  const least = Math.max(2, 0.02 * (s.a1 - s.a0));
  const rows: boolean[] = [];
  for (let c = c0; c <= c1; c++) {
    let n = 0;
    for (let a = s.a0; a <= s.a1; a++) n += seen.at(a, c);
    rows.push(n >= least);
  }
  const near = (r: number[]) =>
    s.mid >= r[0] && s.mid <= r[1] ? 0 : Math.min(Math.abs(s.mid - r[0]), Math.abs(s.mid - r[1]));
  return runs(rows, Math.max(1, Math.round(0.004 * seen.unit)))
    .map(r => [r[0] + c0, r[1] + c0])
    .filter(r => r[1] - r[0] >= 0.006 * seen.unit && r[1] - r[0] <= 0.08 * seen.unit)
    .sort((p, q) => near(p) - near(q))[0];
}

/** The words on the line the stroke touched: ink a little past each end, split where the gap is a space. */
function wordsOn(seen: View, s: Swipe, line: number[]): number[][] {
  const beyond = Math.round(0.2 * seen.unit);
  const b0 = Math.max(0, s.a0 - beyond);
  const b1 = Math.min(seen.along - 1, s.a1 + beyond);
  const cols: boolean[] = [];
  for (let a = b0; a <= b1; a++) {
    let any = false;
    for (let c = line[0]; c <= line[1] && !any; c++) any = seen.at(a, c) === 1;
    cols.push(any);
  }
  // Letters sit a sliver apart and words a space apart: about an eighth of the line's height splits them.
  return runs(cols, Math.max(2, Math.round(0.13 * (line[1] - line[0] + 1))))
    .map(r => [r[0] + b0, r[1] + b0])
    .filter(r => r[1] >= s.a0 && r[0] <= s.a1);
}

/** How far across a word's ink reaches, top to bottom. */
function reachOf(seen: View, line: number[], word: number[]): number[] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let c = line[0]; c <= line[1]; c++)
    for (let a = word[0]; a <= word[1]; a++)
      if (seen.at(a, c)) {
        lo = Math.min(lo, c);
        hi = Math.max(hi, c);
        break;
      }
  return [lo, hi];
}

/** The stroke's points (fractions of the page) settled on the line of writing under it, or null to keep it. */
function snap(points: number[][], ink: MkInk): { points: number[][]; width: number } | null {
  if (!points || points.length < 2 || !ink || !ink.w || !ink.h) return null;
  const xs = points.map(p => p[0] * ink.w);
  const ys = points.map(p => p[1] * ink.h);
  const sideways = Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs);
  const seen = view(ink, sideways);
  const [as, cs] = sideways ? [ys, xs] : [xs, ys];
  const s: Swipe = {
    a0: Math.max(0, Math.floor(Math.min(...as))),
    a1: Math.min(seen.along - 1, Math.ceil(Math.max(...as))),
    mid: cs.reduce((t, c) => t + c, 0) / cs.length,
  };
  const len = s.a1 - s.a0;
  // A swipe, not a dab, and along one line: no more slant than a line's height or a fifth of its length.
  if (len < 0.03 * seen.unit || Math.max(...cs) - Math.min(...cs) > Math.max(0.05 * seen.unit, 0.2 * len)) return null;
  const line = lineUnder(seen, s);
  const words = line ? wordsOn(seen, s, line) : [];
  if (!line || !words.length) return null;
  return ends(seen, line, words, sideways, ink);
}

/** The straightened stroke: each end on the middle of its own word's ink, so a tilted line is followed. */
function ends(seen: View, line: number[], words: number[][], sideways: boolean, ink: MkInk) {
  const first = reachOf(seen, line, words[0]);
  const last = reachOf(seen, line, words[words.length - 1]);
  const high = Math.max(first[1] - first[0], last[1] - last[0]) + 1;
  const pad = 0.2 * high;
  const thick = Math.min(0.06 * seen.unit, Math.max(0.012 * seen.unit, high * 1.3));
  // A round end reaches half the width past its point, so the points sit half a width in.
  let from = words[0][0] - pad + thick / 2;
  let to = words[words.length - 1][1] + pad - thick / 2;
  let c0 = (first[0] + first[1]) / 2;
  let c1 = (last[0] + last[1]) / 2;
  if (to < from) {
    from = to = (from + to) / 2;
    c0 = c1 = (c0 + c1) / 2;
  }
  const r4 = (n: number) => Math.round(n * 10000) / 10000;
  const place = (a: number, c: number) => (sideways ? [r4(c / ink.w), r4(a / ink.h)] : [r4(a / ink.w), r4(c / ink.h)]);
  return { points: [place(from, c0), place(to, c1)], width: r4(thick / seen.unit) };
}

function _img(img: HTMLImageElement | string | null): HTMLImageElement | null {
  return typeof img === 'string' ? document.querySelector<HTMLImageElement>(img) : img;
}

function _key(img: HTMLImageElement | null) {
  return img ? img.currentSrc || img.getAttribute('src') || '' : '';
}

function _pixels(source: CanvasImageSource, w: number, h: number) {
  const scale = Math.min(1, SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(source, 0, 0, canvas.width, canvas.height);
  return inkOf(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

async function _read(src: string, img: HTMLImageElement) {
  try {
    // A picture from this site, or one already in memory, reads straight off the page.
    kept.set(src, _pixels(img, img.naturalWidth, img.naturalHeight));
  } catch {
    // A storage link the browser will not let the page read: a copy of the picture, fetched for its pixels.
    try {
      const bitmap = await createImageBitmap(await (await fetch(src)).blob());
      kept.set(src, _pixels(bitmap, bitmap.width, bitmap.height));
      bitmap.close();
    } catch {
      kept.set(src, null);
    }
  }
  reading.delete(src);
}

/** Start reading the page's ink, so the stroke can snap the moment it is let go. */
function warm(which: HTMLImageElement | string | null) {
  const img = _img(which);
  const src = _key(img);
  if (!img || !src || kept.has(src) || reading.has(src) || !img.complete || !img.naturalWidth) return;
  if (kept.size > 12) kept.delete(kept.keys().next().value as string);
  reading.set(src, _read(src, img));
}

/** The stroke snapped onto its line, in place, when it is a highlight and the page's ink is read. True when it moved. */
function settle(
  line: { type?: string; points?: number[][]; width?: number },
  which: HTMLImageElement | string | null,
): boolean {
  if (!line || line.type !== 'highlight' || !line.points) return false;
  const img = _img(which);
  const ink = kept.get(_key(img));
  if (!ink) {
    warm(img);
    return false;
  }
  const got = snap(line.points, ink);
  if (!got) return false;
  line.points = got.points;
  line.width = got.width;
  return true;
}

export const MarkupSnap = { warm, settle, inkOf, snap };
